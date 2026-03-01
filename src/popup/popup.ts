import type {
  MessageToBackground,
  CrawlSession,
  Recipe,
  Settings,
  MessageToPopup,
  HighlightStyle,
  HighlightEffect,
  LabelPosition,
} from "../shared/types";
import { DEFAULT_HIGHLIGHT } from "../shared/types";
import {
  getRecipes,
  findMatchingRecipe,
  getSession,
  getSettings,
  saveSettings,
} from "../shared/storage";
import { mountWorkflowsPanel } from "./WorkflowsPanel";

// ─── Tab switching ────────────────────────────────────────────────────────

const tabs = document.querySelectorAll<HTMLButtonElement>(".tab-btn");
const contents = document.querySelectorAll<HTMLDivElement>(".tab-content");

let workflowsMounted = false;

tabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab!;
    tabs.forEach((b) => b.classList.remove("active"));
    contents.forEach((c) => c.classList.remove("active"));
    contents.forEach((c) => c.classList.add("hidden"));
    btn.classList.add("active");
    const panel = document.getElementById(`tab-${target}`)!;
    panel.classList.remove("hidden");
    panel.classList.add("active");
    if (target === "results") renderResults();
    if (target === "settings") loadSettings();
    if (target === "workflows" && !workflowsMounted) {
      workflowsMounted = true;
      const root = document.getElementById("workflows-root")!;
      mountWorkflowsPanel(root);
    }
  });
});

// ─── Crawl Tab ────────────────────────────────────────────────────────────

const recipeSelect = document.getElementById("recipe-select") as HTMLSelectElement;
const matchBadge = document.getElementById("recipe-match-badge")!;
const btnStart = document.getElementById("btn-start") as HTMLButtonElement;
const btnStop = document.getElementById("btn-stop") as HTMLButtonElement;
const pageFrom = document.getElementById("page-from") as HTMLInputElement;
const pageTo = document.getElementById("page-to") as HTMLInputElement;
const delayMs = document.getElementById("delay-ms") as HTMLInputElement;
const progressSection = document.getElementById("progress-section")!;
const progressLabel = document.getElementById("progress-label")!;
const itemsCount = document.getElementById("items-count")!;
const progressFill = document.getElementById("progress-fill") as HTMLElement;
const logEntries = document.getElementById("log-entries")!;
const latestPreview = document.getElementById("latest-item-preview")!;

async function initCrawlTab() {
  const recipes = await getRecipes();
  recipeSelect.innerHTML = "";

  if (recipes.length === 0) {
    recipeSelect.innerHTML = '<option value="">No recipes — open Options to create one</option>';
    btnStart.disabled = true;
    return;
  }

  // Get current tab URL and auto-select matching recipe
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const currentUrl = tab?.url ?? "";

  let matched: Recipe | null = null;

  for (const r of recipes) {
    const opt = document.createElement("option");
    opt.value = r.id;
    opt.textContent = r.name;
    recipeSelect.appendChild(opt);
    if (!matched && new RegExp(r.urlPattern).test(currentUrl)) {
      matched = r;
    }
  }

  if (matched) {
    recipeSelect.value = matched.id;
    matchBadge.textContent = "✓ Matched";
    matchBadge.className = "badge badge-success";
    delayMs.value = String(matched.delayMs);
  } else {
    matchBadge.textContent = "No match";
    matchBadge.className = "badge badge-warn";
  }

  recipeSelect.addEventListener("change", () => {
    const r = recipes.find((x) => x.id === recipeSelect.value);
    if (r) delayMs.value = String(r.delayMs);
  });

  // Restore live session if running
  const session = await getSession();
  if (session && session.status === "running") {
    renderProgress(session);
    setBusy(true);
  }
}

btnStart.addEventListener("click", async () => {
  const recipeId = recipeSelect.value;
  if (!recipeId) return;

  const from = parseInt(pageFrom.value, 10);
  const to = parseInt(pageTo.value, 10);
  const delay = parseInt(delayMs.value, 10);

  setBusy(true);
  progressSection.classList.remove("hidden");
  logEntries.innerHTML = "";
  latestPreview.textContent = "—";

  await chrome.runtime.sendMessage<MessageToBackground>({
    type: "START_CRAWL",
    recipeId,
    fromPage: from,
    toPage: to,
    delayMs: delay,
  });
});

btnStop.addEventListener("click", async () => {
  await chrome.runtime.sendMessage<MessageToBackground>({ type: "STOP_CRAWL" });
  setBusy(false);
});

function setBusy(busy: boolean) {
  btnStart.disabled = busy;
  btnStop.disabled = !busy;
  recipeSelect.disabled = busy;
  pageFrom.disabled = busy;
  pageTo.disabled = busy;
  delayMs.disabled = busy;
}

function renderProgress(session: CrawlSession) {
  progressSection.classList.remove("hidden");

  const total = session.toPage - session.fromPage + 1;
  const done = session.currentPage - session.fromPage + (session.status !== "running" ? 1 : 0);
  const pct = Math.round((done / total) * 100);

  progressLabel.textContent = `Page ${session.currentPage}/${session.toPage}`;
  itemsCount.textContent = `${session.items.length} items`;
  progressFill.style.width = `${pct}%`;

  // Show last 20 log entries
  const recent = session.logs.slice(-20);
  logEntries.innerHTML = recent
    .map((l) => {
      const time = new Date(l.timestamp).toLocaleTimeString();
      return `<div class="log-entry log-${l.level}">[${time}] ${l.message}</div>`;
    })
    .join("");
  logEntries.scrollTop = logEntries.scrollHeight;

  // Latest item preview
  if (session.items.length > 0) {
    const last = session.items[session.items.length - 1];
    latestPreview.textContent = JSON.stringify(last.data, null, 2).slice(0, 400);
  }
}

// ─── Results Tab ──────────────────────────────────────────────────────────

const totalCount = document.getElementById("total-count")!;
const resultsList = document.getElementById("results-list")!;
const btnExport = document.getElementById("btn-export") as HTMLButtonElement;
const btnClear = document.getElementById("btn-clear") as HTMLButtonElement;

async function renderResults() {
  const session = await getSession();
  const items = session?.items ?? [];
  totalCount.textContent = `${items.length} items collected`;

  resultsList.innerHTML = items
    .map(
      (item, i) => `
    <div class="result-item" data-idx="${i}">
      <div class="result-header">
        <span class="result-num">#${i + 1}</span>
        <span class="result-page">page ${item.page}</span>
        <button class="toggle-btn" data-idx="${i}">▶</button>
      </div>
      <pre class="result-body hidden" id="result-body-${i}">${JSON.stringify(item.data, null, 2)}</pre>
    </div>`
    )
    .join("");

  resultsList.querySelectorAll<HTMLButtonElement>(".toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = btn.dataset.idx!;
      const body = document.getElementById(`result-body-${idx}`)!;
      const hidden = body.classList.toggle("hidden");
      btn.textContent = hidden ? "▶" : "▼";
    });
  });
}

btnExport.addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage<MessageToBackground>({ type: "EXPORT_DATA" });
  const items = (response as { items: unknown[] }).items;
  const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `crawl-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

btnClear.addEventListener("click", async () => {
  await chrome.storage.local.remove("current_session");
  resultsList.innerHTML = "";
  totalCount.textContent = "0 items collected";
});

// ─── Settings Tab ─────────────────────────────────────────────────────────

const modelSelect = document.getElementById("model-select") as HTMLSelectElement;
const apiKeysList = document.getElementById("api-keys-list")!;
const btnAddKey = document.getElementById("btn-add-key") as HTMLButtonElement;
const btnSaveSettings = document.getElementById("btn-save-settings") as HTMLButtonElement;
const settingsMsg = document.getElementById("settings-msg")!;

let currentSettings: Settings = { apiKeys: [], model: "gemini-2.5-flash", highlight: { ...DEFAULT_HIGHLIGHT } };

async function loadSettings() {
  currentSettings = await getSettings();
  // Ensure highlight exists with defaults
  if (!currentSettings.highlight) currentSettings.highlight = { ...DEFAULT_HIGHLIGHT };
  modelSelect.value = currentSettings.model;
  renderApiKeys();
  loadHighlightUI(currentSettings.highlight);
}

function renderApiKeys() {
  apiKeysList.innerHTML = currentSettings.apiKeys
    .map(
      (key, i) => `
    <div class="key-row">
      <input type="password" class="key-input" data-idx="${i}" value="${key}" placeholder="AIza..." />
      <button class="btn btn-danger btn-xs remove-key" data-idx="${i}">×</button>
    </div>`
    )
    .join("");

  apiKeysList.querySelectorAll<HTMLButtonElement>(".remove-key").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.idx!, 10);
      currentSettings.apiKeys.splice(idx, 1);
      renderApiKeys();
    });
  });

  apiKeysList.querySelectorAll<HTMLInputElement>(".key-input").forEach((input) => {
    input.addEventListener("change", () => {
      const idx = parseInt(input.dataset.idx!, 10);
      currentSettings.apiKeys[idx] = input.value.trim();
    });
  });
}

btnAddKey.addEventListener("click", () => {
  currentSettings.apiKeys.push("");
  renderApiKeys();
  // Focus last input
  const inputs = apiKeysList.querySelectorAll<HTMLInputElement>(".key-input");
  inputs[inputs.length - 1]?.focus();
});

btnSaveSettings.addEventListener("click", async () => {
  currentSettings.model = modelSelect.value;
  // Sync all inputs
  apiKeysList.querySelectorAll<HTMLInputElement>(".key-input").forEach((input) => {
    const idx = parseInt(input.dataset.idx!, 10);
    currentSettings.apiKeys[idx] = input.value.trim();
  });
  currentSettings.apiKeys = currentSettings.apiKeys.filter((k) => k.length > 0);
  currentSettings.highlight = readHighlightUI();

  await saveSettings(currentSettings);
  settingsMsg.textContent = "✓ Saved!";
  settingsMsg.classList.remove("hidden");
  setTimeout(() => settingsMsg.classList.add("hidden"), 2000);
  renderApiKeys();
});

document.getElementById("open-options")!.addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

// ─── Highlight Config UI ──────────────────────────────────────────────

const effectPillsContainer = document.getElementById("effect-pills")!;
const colorInput = document.getElementById("highlight-color") as HTMLInputElement;
const colorSwatches = document.getElementById("color-swatches")!;
const opacityInput = document.getElementById("highlight-opacity") as HTMLInputElement;
const opacityVal = document.getElementById("highlight-opacity-val")!;
const labelPosSelect = document.getElementById("highlight-label-pos") as HTMLSelectElement;
const showCountCb = document.getElementById("highlight-show-count") as HTMLInputElement;

let currentEffect: HighlightEffect = "glow";

function loadHighlightUI(h: HighlightStyle) {
  currentEffect = h.effect;
  colorInput.value = h.color;
  opacityInput.value = String(h.opacity);
  opacityVal.textContent = `${Math.round(h.opacity * 100)}%`;
  labelPosSelect.value = h.labelPosition;
  showCountCb.checked = h.showCount;

  // Effect pills
  effectPillsContainer.querySelectorAll<HTMLButtonElement>(".effect-pill").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.effect === h.effect);
  });

  // Color swatches
  syncSwatchActive(h.color);
}

function readHighlightUI(): HighlightStyle {
  return {
    color: colorInput.value,
    effect: currentEffect,
    opacity: parseFloat(opacityInput.value),
    labelPosition: labelPosSelect.value as LabelPosition,
    showCount: showCountCb.checked,
  };
}

// Effect pills
effectPillsContainer.querySelectorAll<HTMLButtonElement>(".effect-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentEffect = btn.dataset.effect as HighlightEffect;
    effectPillsContainer.querySelectorAll(".effect-pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  });
});

// Color swatches
colorSwatches.querySelectorAll<HTMLButtonElement>(".swatch").forEach((sw) => {
  sw.addEventListener("click", () => {
    colorInput.value = sw.dataset.color!;
    syncSwatchActive(sw.dataset.color!);
  });
});

colorInput.addEventListener("input", () => syncSwatchActive(colorInput.value));

function syncSwatchActive(color: string) {
  colorSwatches.querySelectorAll<HTMLButtonElement>(".swatch").forEach((sw) => {
    sw.classList.toggle("active", sw.dataset.color?.toLowerCase() === color.toLowerCase());
  });
}

// Opacity range live label
opacityInput.addEventListener("input", () => {
  opacityVal.textContent = `${Math.round(parseFloat(opacityInput.value) * 100)}%`;
});

// ─── Background Message Listener ─────────────────────────────────────────

chrome.runtime.onMessage.addListener((message: MessageToPopup) => {
  switch (message.type) {
    case "PROGRESS":
      renderProgress(message.session);
      break;

    case "CRAWL_DONE":
      renderProgress(message.session);
      setBusy(false);
      progressLabel.textContent = `✓ Done — Page ${message.session.toPage}/${message.session.toPage}`;
      progressFill.style.width = "100%";
      // Auto-switch to results tab
      setTimeout(() => {
        const resultsBtn = document.querySelector<HTMLButtonElement>('[data-tab="results"]');
        resultsBtn?.click();
      }, 800);
      break;

    case "CRAWL_ERROR":
      setBusy(false);
      appendLog("error", `Error: ${message.message}`);
      break;
  }
});

function appendLog(level: string, message: string) {
  const time = new Date().toLocaleTimeString();
  const div = document.createElement("div");
  div.className = `log-entry log-${level}`;
  div.textContent = `[${time}] ${message}`;
  logEntries.appendChild(div);
  logEntries.scrollTop = logEntries.scrollHeight;
  progressSection.classList.remove("hidden");
}

// ─── Init ─────────────────────────────────────────────────────────────────

initCrawlTab();
