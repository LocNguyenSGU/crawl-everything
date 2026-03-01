import type {
  MessageToBackground,
  CrawlSession,
  ExtractedItem,
  LogEntry,
  Recipe,
  SelectorConfig,
  ContentResponse,
  HighlightStyle,
  WorkflowMessage,
} from "../shared/types";
import { DEFAULT_HIGHLIGHT } from "../shared/types";
import { getRecipes, getSession, saveSession, getSettings } from "../shared/storage";
import { GeminiClient } from "../shared/gemini";
import { IndexedDBAdapter } from "../shared/storage/idb-adapter";
import { WorkflowRunner } from "./run-engine/WorkflowRunner";

// ─── State ────────────────────────────────────────────────────────────────

let isCrawling = false;
let stopRequested = false;
let activeTabId: number | null = null;
const gemini = new GeminiClient();
const storage = new IndexedDBAdapter();
let activeRunner: WorkflowRunner | null = null;

// ─── Message Handler ──────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (message: MessageToBackground | WorkflowMessage, _sender, sendResponse) => {
    (async () => {
      switch (message.type) {
        case "START_CRAWL":
          sendResponse({ ok: true });
          await startCrawl(message.recipeId, message.fromPage, message.toPage, message.delayMs);
          break;
        case "STOP_CRAWL":
          stopRequested = true;
          sendResponse({ ok: true });
          break;
        case "GET_SESSION": {
          const session = await getSession();
          sendResponse({ session });
          break;
        }
        case "EXPORT_DATA": {
          const session = await getSession();
          sendResponse({ items: session?.items ?? [] });
          break;
        }

        // ─── Workflow Engine messages ──────────────────────────────────
        case "RUN_WORKFLOW": {
          sendResponse({ ok: true, runId: "pending" });
          await runWorkflow((message as WorkflowMessage & { type: "RUN_WORKFLOW" }).workflowId);
          break;
        }
        case "STOP_RUN": {
          activeRunner?.stop();
          sendResponse({ ok: true });
          break;
        }
        case "GET_RUN": {
          const { runId } = message as WorkflowMessage & { type: "GET_RUN" };
          const run = await storage.getRun(runId);
          const nodeStates = await storage.getNodeStates(runId);
          sendResponse({ run, nodeStates });
          break;
        }
      }
    })();
    return true;
  }
);

// ─── Crawl Orchestration ──────────────────────────────────────────────────

async function startCrawl(
  recipeId: string,
  fromPage: number,
  toPage: number,
  delayMs: number
): Promise<void> {
  if (isCrawling) return;

  const recipes = await getRecipes();
  const recipe = recipes.find((r) => r.id === recipeId);
  if (!recipe) {
    broadcast({ type: "CRAWL_ERROR", message: `Recipe not found: ${recipeId}` });
    return;
  }

  await gemini.init();

  if (gemini.keyCount === 0) {
    broadcast({ type: "CRAWL_ERROR", message: "No API keys configured. Add Gemini API keys in Settings." });
    return;
  }

  isCrawling = true;
  stopRequested = false;

  const settings = await getSettings();
  const highlightStyle: HighlightStyle = { ...DEFAULT_HIGHLIGHT, ...settings.highlight };

  // Find the active tab once and track its ID throughout the crawl
  const allTabs = await chrome.tabs.query({ active: true });
  const tab = allTabs.find((t) => t.url && !t.url.startsWith("chrome")) ?? allTabs[0];
  if (!tab?.id) {
    broadcast({ type: "CRAWL_ERROR", message: "No suitable tab found. Open the target page first." });
    isCrawling = false;
    return;
  }
  activeTabId = tab.id;
  const baseUrl = tab.url ?? "";

  const session: CrawlSession = {
    id: crypto.randomUUID(),
    recipeName: recipe.name,
    recipeId: recipe.id,
    startedAt: Date.now(),
    status: "running",
    currentPage: fromPage,
    fromPage,
    toPage,
    items: [],
    logs: [],
  };
  await saveSession(session);

  for (let page = fromPage; page <= toPage; page++) {
    if (stopRequested) {
      session.status = "stopped";
      log(session, "info", "Crawl stopped by user.");
      break;
    }

    session.currentPage = page;
    log(session, "info", `Starting page ${page}/${toPage}...`);

    try {
      const targetUrl = buildPageUrl(baseUrl, recipe, page);
      await navigateTab(targetUrl);

      // Wait for at least one selector to appear in DOM (JS-rendered pages)
      const appeared = await waitForSelectors(recipe.selectors, 6000);
      if (!appeared) {
        log(session, "warn", `Page ${page}: timed out waiting for selectors after 6s — extracting anyway.`);
      }
      // Extra settle time for React/Vue hydration
      await sleep(300);

      const domData = await extractDom(recipe, highlightStyle);
      if (!domData) {
        log(session, "warn", `Page ${page}: content script returned no data — check selectors or reload the page.`);
        await saveSession(session);
        broadcast({ type: "PROGRESS", session: clone(session) });
        await sleep(delayMs);
        continue;
      }

      // Check if all selectors returned empty content
      const allEmpty = Object.values(domData).every(
        (v) => (Array.isArray(v) ? v.length === 0 : v === "")
      );

      // Log per-selector hit count for debugging
      const selectorSummary = Object.entries(domData)
        .map(([name, v]) => `${name}=${Array.isArray(v) ? v.length : (v ? 1 : 0)}`)
        .join(", ");
      log(session, "info", `Page ${page}: DOM extracted — ${selectorSummary}`);

      if (allEmpty) {
        log(session, "warn", `Page ${page}: all selectors returned empty — check CSS selectors in recipe.`);
        await saveSession(session);
        broadcast({ type: "PROGRESS", session: clone(session) });
        await sleep(delayMs);
        continue;
      }

      const rawHtml = Object.entries(domData)
        .map(([name, content]) =>
          `<!-- selector: ${name} -->\n${Array.isArray(content) ? content.join("\n") : content}`
        )
        .join("\n\n");

      const keyHint = gemini.currentKey.slice(-6);
      log(session, "info", `Page ${page}: calling Gemini (key …${keyHint})`);

      let extracted: unknown;
      try {
        extracted = await gemini.extract(rawHtml, recipe.extractionPrompt);
      } catch (e) {
        const msg = (e as Error).message;
        log(session, "error", `Gemini error: ${msg}`);
        if (msg.includes("exhausted")) {
          session.status = "error";
          await saveSession(session);
          broadcast({ type: "CRAWL_ERROR", message: msg });
          isCrawling = false;
          return;
        }
        await sleep(delayMs);
        continue;
      }

      const items = Array.isArray(extracted) ? extracted : [extracted];
      for (const data of items) {
        const item: ExtractedItem = {
          page,
          url: targetUrl,
          data,
          extractedAt: Date.now(),
        };
        session.items.push(item);
      }

      log(session, "info", `Page ${page}: +${items.length} items → total ${session.items.length}`);
      await saveSession(session);
      broadcast({ type: "PROGRESS", session: clone(session) });

      if (items.length === 0) {
        log(session, "info", "Empty page — stopping early.");
        break;
      }

      if (page < toPage) await sleep(delayMs);
    } catch (err) {
      log(session, "error", `Page ${page} error: ${(err as Error).message}`);
      await saveSession(session);
      broadcast({ type: "PROGRESS", session: clone(session) });
    }
  }

  if (session.status === "running") session.status = "done";
  await saveSession(session);
  broadcast({ type: "CRAWL_DONE", session: clone(session) });
  isCrawling = false;
  activeTabId = null;
}

// ─── URL Building ─────────────────────────────────────────────────────────

function buildPageUrl(baseUrl: string, recipe: Recipe, page: number): string {
  const url = new URL(baseUrl);
  if (recipe.pagination.type === "url-param") {
    url.searchParams.set(recipe.pagination.param, String(page));
  }
  return url.toString();
}

// ─── Navigation ───────────────────────────────────────────────────────────

async function navigateTab(url: string): Promise<void> {
  if (!activeTabId) throw new Error("No active tab tracked");

  const tab = await chrome.tabs.get(activeTabId);
  const currentUrl = tab.url ?? "";
  if (currentUrl === url) return;

  await chrome.tabs.update(activeTabId, { url });

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error("Tab navigation timeout (15s)"));
    }, 15_000);

    const listener = (tabId: number, info: chrome.tabs.TabChangeInfo) => {
      if (tabId === activeTabId && info.status === "complete") {
        clearTimeout(timeout);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

// ─── DOM Extraction ───────────────────────────────────────────────────────

async function extractDom(
  recipe: Recipe,
  highlightStyle: HighlightStyle
): Promise<Record<string, string | string[]> | null> {
  if (!activeTabId) return null;
  const tabId = activeTabId;
  const msg = { type: "EXTRACT_DOM", selectors: recipe.selectors, highlightStyle };

  const trySend = async () =>
    (await chrome.tabs.sendMessage(tabId, msg)) as ContentResponse;

  try {
    const response = await trySend();
    if (response.type === "DOM_RESULT") return response.data;
    return null;
  } catch {
    // Content script missing or context invalidated — reinject and retry once.
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content/content-script.js"],
      });
      await new Promise((r) => setTimeout(r, 400));
      const response = await trySend();
      if (response.type === "DOM_RESULT") return response.data;
      return null;
    } catch (err) {
      console.error("[Crawler] extractDom failed after reinject:", err);
      return null;
    }
  }
}

// ─── Wait for Selectors ───────────────────────────────────────────────────

/**
 * Poll the tab's DOM until at least one CSS selector matches an element,
 * or until timeoutMs is reached. Returns true if found, false on timeout.
 */
async function waitForSelectors(selectors: SelectorConfig[], timeoutMs: number): Promise<boolean> {
  if (!activeTabId) return false;
  const tabId = activeTabId;
  const cssSelectors = selectors.map((s) => s.selector);
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const results = await chrome.scripting.executeScript<string[], boolean>({
        target: { tabId },
        func: (selList: string[]) => selList.some((sel) => {
          try { return document.querySelector(sel) !== null; } catch { return false; }
        }),
        args: [cssSelectors],
      });
      if (results?.[0]?.result === true) return true;
    } catch {
      // Tab may still be loading — keep polling
    }
    await sleep(300);
  }
  return false;
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function log(session: CrawlSession, level: LogEntry["level"], message: string): void {
  session.logs.push({ timestamp: Date.now(), level, message });
  if (session.logs.length > 200) session.logs.splice(0, session.logs.length - 200);
}

function broadcast(message: object): void {
  chrome.runtime.sendMessage(message).catch(() => {/* popup closed - ignore */});
}

function clone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─── Workflow Engine orchestration ────────────────────────────────────────

async function runWorkflow(workflowId: string): Promise<void> {
  if (activeRunner) {
    console.warn("[Workflow] A run is already active — stop it first");
    return;
  }

  const workflow = await storage.getWorkflow(workflowId);
  if (!workflow) {
    broadcast({ type: "RUN_ERROR", runId: "unknown", message: `Workflow ${workflowId} not found` });
    return;
  }

  // Get active tab
  const [tab] = await chrome.tabs.query({ active: true });
  const tabId = tab?.id ?? activeTabId;
  if (!tabId) {
    broadcast({ type: "RUN_ERROR", runId: "unknown", message: "No active tab found" });
    return;
  }

  await gemini.init();

  activeRunner = new WorkflowRunner(workflow, tabId, storage, gemini, broadcast);
  try {
    await activeRunner.execute();
  } finally {
    activeRunner = null;
  }
}

chrome.runtime.onInstalled.addListener(() => {
  console.log("[Crawler] Extension ready");
});
