import type { NavigateConfig, RunContext } from "../../../shared/types";
import { resolveTemplate, logInfo, logWarn } from "../context";

export async function executeNavigate(
  config: NavigateConfig,
  ctx: RunContext,
  tabId: number
): Promise<void> {
  const url = resolveTemplate(config.url, ctx);
  const timeoutMs = config.timeoutMs ?? 8000;
  const settleMs = config.settleMs ?? 300;

  logInfo(ctx, `Navigating to: ${url}`);

  await chrome.tabs.update(tabId, { url });
  await waitTabLoad(tabId, timeoutMs);

  if (config.waitFor) {
    logInfo(ctx, `Waiting for selector: ${config.waitFor}`);
    await waitForSelector(tabId, config.waitFor, timeoutMs);
  }

  if (settleMs > 0) {
    await sleep(settleMs);
  }

  logInfo(ctx, `Navigation complete: ${url}`);
}

// ─── Helpers ──────────────────────────────────────────────────────────────

async function waitTabLoad(tabId: number, timeoutMs: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error(`Tab ${tabId} load timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    function listener(id: number, info: chrome.tabs.TabChangeInfo) {
      if (id === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }

    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function waitForSelector(tabId: number, selector: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const [result] = await chrome.scripting.executeScript({
        target: { tabId },
        func: (sel: string) => !!document.querySelector(sel),
        args: [selector],
      });
      if (result?.result === true) return;
    } catch {
      // content script not ready yet — keep polling
    }
    await sleep(300);
  }
  // Non-fatal: just warn and continue
  console.warn(`[navigate] Selector "${selector}" not found within ${timeoutMs}ms — continuing`);
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
