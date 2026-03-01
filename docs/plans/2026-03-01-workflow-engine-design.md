# Workflow Engine — Chi tiết triển khai 5 Phase

> Ngày tạo: 2026-03-01  
> Mục tiêu: Nâng cấp extension từ Recipe đơn giản sang Node-based Workflow Engine (kiểu n8n)

---

## Tổng quan kiến trúc

```
┌─────────────────────────────────────────────────────────┐
│                    Chrome Extension                      │
│                                                          │
│  ┌──────────┐   ┌──────────────────┐   ┌─────────────┐  │
│  │  Popup   │   │  Editor (React)  │   │  Content    │  │
│  │ (React)  │   │  React Flow      │   │  Script     │  │
│  └────┬─────┘   └────────┬─────────┘   └──────┬──────┘  │
│       │                  │                     │         │
│       └──────────────────▼─────────────────────┘         │
│                          │ chrome.runtime.sendMessage     │
│                ┌─────────▼────────┐                       │
│                │ Service Worker   │                       │
│                │ WorkflowRunner   │                       │
│                │ NodeExecutors    │                       │
│                └─────────┬────────┘                       │
│                          │                               │
│                ┌─────────▼────────┐                       │
│                │   IndexedDB      │                       │
│                │ (idb-adapter)    │                       │
│                └──────────────────┘                       │
└─────────────────────────────────────────────────────────┘
```

---

## Phase 1 — Foundation

### Mục tiêu
Cài dependencies, tạo type schema mới, setup IndexedDB, cấu hình Vite cho React.
Không break code hiện tại — chạy song song.

### 1.1 Cài dependencies

```bash
npm install react react-dom @reactflow/core idb
npm install -D @types/react @types/react-dom @vitejs/plugin-react
```

### 1.2 Vite config — thêm React plugin + editor entry

**File:** `vite.config.ts`

```typescript
import { defineConfig } from "vite";
import { resolve } from "path";
import { viteStaticCopy } from "vite-plugin-static-copy";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: "src/popup/popup.html",     dest: "popup" },
        { src: "src/popup/popup.css",      dest: "popup" },
        { src: "src/editor/editor.html",   dest: "editor" },
        { src: "src/editor/editor.css",    dest: "editor" },
        // options cũ vẫn giữ trong giai đoạn transition
        { src: "src/options/options.html", dest: "options" },
        { src: "src/options/options.css",  dest: "options" },
      ],
    }),
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        "background/service-worker": resolve(__dirname, "src/background/service-worker.ts"),
        "content/content-script":    resolve(__dirname, "src/content/content-script.ts"),
        "popup/popup":               resolve(__dirname, "src/popup/popup.ts"),
        "editor/editor":             resolve(__dirname, "src/editor/editor.tsx"),  // NEW
        "options/options":           resolve(__dirname, "src/options/options.ts"), // giữ tạm
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
  publicDir: "public",
});
```

### 1.3 Manifest — thêm editor page

**File:** `public/manifest.json` — thêm vào `options_ui`:

```json
{
  "options_ui": {
    "page": "editor/editor.html",
    "open_in_tab": true
  }
}
```

### 1.4 Type Schema mới

**File:** `src/shared/types.ts` — **thêm** vào cuối file (giữ nguyên types cũ cho backward compat):

```typescript
// ═══════════════════════════════════════════════════════
// WORKFLOW ENGINE TYPES
// ═══════════════════════════════════════════════════════

export type NodeType =
  | "trigger"
  | "navigate"
  | "extract"
  | "condition"
  | "loop"
  | "merge"
  | "custom-js"
  | "output";

// ─── Node Configs ─────────────────────────────────────

export interface TriggerConfig {
  mode: "manual" | "url-list" | "repeat-last";
  urls?: string[];          // dùng khi mode = "url-list"
}

export interface NavigateConfig {
  url: string;              // hỗ trợ template: "{{item.href}}", "{{page}}"
  waitFor?: string;         // CSS selector chờ xuất hiện trước khi tiếp tục
  timeoutMs?: number;       // default 8000
  settleMs?: number;        // thêm delay sau khi waitFor thỏa (default 300)
}

export interface ExtractConfig {
  selectors: SelectorConfig[];
  prompt?: string;          // nếu có → gọi Gemini
  outputVar: string;        // tên biến lưu vào context, ví dụ "tier1"
  linkField?: string;       // tên selector chứa href, dùng cho Loop sau này
}

export interface ConditionRule {
  source: "dom" | "url" | "data";
  // dom: document.querySelector(selector) !== null
  // url: window.location.href op value
  // data: get(context.variables, path) op value
  selector?: string;        // dùng khi source = "dom"
  path?: string;            // dùng khi source = "data", ví dụ "tier1.items.length"
  op: "exists" | "not-exists" | "contains" | "not-contains" | "equals" | "gt" | "lt";
  value?: string | number;
}

export interface ConditionConfig {
  rules: ConditionRule[];
  logic: "AND" | "OR";
  // Node này có 2 output handle: "true" và "false"
}

export interface LoopConfig {
  iterateOver: string;      // template trỏ đến array, ví dụ "{{tier1.items}}"
  itemVar?: string;         // tên biến item trong vòng lặp, default "item"
  concurrency?: number;     // default 1 (sequential), mở rộng sau
}

export interface MergeConfig {
  sources: string[];        // ["{{item}}", "{{tier2}}"] — deep merge thứ tự từ trái sang phải
  outputVar: string;
}

export interface CustomJsConfig {
  code: string;             // chạy trong content script context
  outputVar?: string;       // nếu code return value, lưu vào đây
}

export interface OutputConfig {
  format: "json";
  filename?: string;        // template, ví dụ "crawl-{{run.startedAt}}"
  saveToDb: boolean;        // default true
  autoExport?: boolean;     // tự export file khi xong
}

export type NodeConfig =
  | TriggerConfig
  | NavigateConfig
  | ExtractConfig
  | ConditionConfig
  | LoopConfig
  | MergeConfig
  | CustomJsConfig
  | OutputConfig;

// ─── Workflow Graph ────────────────────────────────────

export interface WorkflowNode {
  id: string;
  type: NodeType;
  label: string;
  position: { x: number; y: number };
  config: NodeConfig;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: "true" | "false" | "loop-body" | "loop-done"; // Condition/Loop handles
  label?: string;
}

export interface Workflow {
  id: string;
  name: string;
  version: "1.0";
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: number;
  updatedAt: number;
}

// ─── Run State ─────────────────────────────────────────

export type RunStatus = "running" | "paused" | "done" | "error" | "stopped";
export type NodeRunStatus = "pending" | "running" | "done" | "error" | "skipped";

export interface RunContext {
  runId: string;
  workflowId: string;
  variables: Record<string, unknown>;  // tất cả outputVar tích lũy
  currentItem?: unknown;               // item hiện tại trong Loop
  loopIndex?: number;
  page: number;
  logs: RunLogEntry[];
}

export interface RunLogEntry {
  timestamp: number;
  level: "info" | "warn" | "error";
  nodeId: string;
  message: string;
}

export interface WorkflowRun {
  runId: string;
  workflowId: string;
  workflowName: string;
  status: RunStatus;
  startedAt: number;
  finishedAt?: number;
  itemCount: number;
}

export interface NodeRunState {
  runId: string;
  nodeId: string;
  status: NodeRunStatus;
  output?: unknown;
  error?: string;
  startedAt: number;
  finishedAt?: number;
}

// ─── Messages ──────────────────────────────────────────

export type MessageToBackground =
  // Giữ nguyên cũ...
  | { type: "START_CRAWL"; recipeId: string; fromPage: number; toPage: number; delayMs: number }
  | { type: "STOP_CRAWL" }
  | { type: "GET_SESSION" }
  | { type: "EXPORT_DATA" }
  // Mới - Workflow Engine
  | { type: "RUN_WORKFLOW"; workflowId: string }
  | { type: "STOP_RUN"; runId: string }
  | { type: "RESUME_RUN"; runId: string }
  | { type: "GET_RUN"; runId: string };

export type MessageToPopup =
  | { type: "PROGRESS"; session: CrawlSession }        // cũ
  | { type: "CRAWL_DONE"; session: CrawlSession }      // cũ
  | { type: "CRAWL_ERROR"; message: string }           // cũ
  | { type: "RUN_PROGRESS"; runId: string; log: RunLogEntry; itemCount: number }  // mới
  | { type: "RUN_DONE"; runId: string; itemCount: number }                        // mới
  | { type: "RUN_ERROR"; runId: string; message: string };                        // mới
```

### 1.5 IndexedDB Setup

**File:** `src/shared/storage/db.ts`

```typescript
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Workflow, WorkflowRun, NodeRunState } from "../types";

interface CrawlerDB extends DBSchema {
  workflows: {
    key: string;
    value: Workflow;
    indexes: { "by-updated": number };
  };
  runs: {
    key: string;
    value: WorkflowRun;
    indexes: { "by-workflow": string; "by-started": number };
  };
  run_states: {
    key: [string, string]; // [runId, nodeId]
    value: NodeRunState;
    indexes: { "by-run": string };
  };
  run_items: {
    key: [string, number]; // [runId, index]
    value: { runId: string; index: number; data: unknown; savedAt: number };
    indexes: { "by-run": string };
  };
  settings: {
    key: string;
    value: unknown;
  };
}

let _db: IDBPDatabase<CrawlerDB> | null = null;

export async function getDb(): Promise<IDBPDatabase<CrawlerDB>> {
  if (_db) return _db;
  _db = await openDB<CrawlerDB>("crawler_db", 1, {
    upgrade(db) {
      // workflows
      const wfStore = db.createObjectStore("workflows", { keyPath: "id" });
      wfStore.createIndex("by-updated", "updatedAt");

      // runs
      const runStore = db.createObjectStore("runs", { keyPath: "runId" });
      runStore.createIndex("by-workflow", "workflowId");
      runStore.createIndex("by-started", "startedAt");

      // run_states
      const stateStore = db.createObjectStore("run_states", { keyPath: ["runId", "nodeId"] });
      stateStore.createIndex("by-run", "runId");

      // run_items
      const itemStore = db.createObjectStore("run_items", { keyPath: ["runId", "index"] });
      itemStore.createIndex("by-run", "runId");

      // settings
      db.createObjectStore("settings", { keyPath: "key" });
    },
  });
  return _db;
}
```

**File:** `src/shared/storage/adapter.ts`

```typescript
import type { Workflow, WorkflowRun, NodeRunState } from "../types";

export interface StorageAdapter {
  // Workflows
  getWorkflows(): Promise<Workflow[]>;
  getWorkflow(id: string): Promise<Workflow | undefined>;
  saveWorkflow(w: Workflow): Promise<void>;
  deleteWorkflow(id: string): Promise<void>;

  // Runs
  getRuns(workflowId?: string): Promise<WorkflowRun[]>;
  getRun(runId: string): Promise<WorkflowRun | undefined>;
  saveRun(run: WorkflowRun): Promise<void>;

  // Node states (cho resume)
  getNodeStates(runId: string): Promise<NodeRunState[]>;
  saveNodeState(state: NodeRunState): Promise<void>;

  // Items
  appendItem(runId: string, data: unknown): Promise<number>; // returns index
  getItems(runId: string): Promise<unknown[]>;
}
```

**File:** `src/shared/storage/idb-adapter.ts`

```typescript
import { getDb } from "./db";
import type { StorageAdapter } from "./adapter";
import type { Workflow, WorkflowRun, NodeRunState } from "../types";

export class IndexedDBAdapter implements StorageAdapter {
  async getWorkflows(): Promise<Workflow[]> {
    const db = await getDb();
    return db.getAll("workflows");
  }

  async getWorkflow(id: string): Promise<Workflow | undefined> {
    const db = await getDb();
    return db.get("workflows", id);
  }

  async saveWorkflow(w: Workflow): Promise<void> {
    const db = await getDb();
    await db.put("workflows", w);
  }

  async deleteWorkflow(id: string): Promise<void> {
    const db = await getDb();
    await db.delete("workflows", id);
  }

  async getRuns(workflowId?: string): Promise<WorkflowRun[]> {
    const db = await getDb();
    if (workflowId) {
      return db.getAllFromIndex("runs", "by-workflow", workflowId);
    }
    return db.getAll("runs");
  }

  async getRun(runId: string): Promise<WorkflowRun | undefined> {
    const db = await getDb();
    return db.get("runs", runId);
  }

  async saveRun(run: WorkflowRun): Promise<void> {
    const db = await getDb();
    await db.put("runs", run);
  }

  async getNodeStates(runId: string): Promise<NodeRunState[]> {
    const db = await getDb();
    return db.getAllFromIndex("run_states", "by-run", runId);
  }

  async saveNodeState(state: NodeRunState): Promise<void> {
    const db = await getDb();
    await db.put("run_states", state);
  }

  async appendItem(runId: string, data: unknown): Promise<number> {
    const db = await getDb();
    const existing = await db.getAllFromIndex("run_items", "by-run", runId);
    const index = existing.length;
    await db.put("run_items", { runId, index, data, savedAt: Date.now() });
    return index;
  }

  async getItems(runId: string): Promise<unknown[]> {
    const db = await getDb();
    const rows = await db.getAllFromIndex("run_items", "by-run", runId);
    rows.sort((a, b) => a.index - b.index);
    return rows.map((r) => r.data);
  }
}
```

---

## Phase 2 — Run Engine

### Mục tiêu
Toàn bộ logic thực thi workflow. Có thể test end-to-end bằng JSON tay trước khi có UI.

### 2.1 Template Resolver

**File:** `src/background/run-engine/context.ts`

```typescript
import type { RunContext } from "../../shared/types";

/**
 * Resolve template strings: "{{item.href}}" → actual value from context
 * Hỗ trợ: {{varName}}, {{varName.field}}, {{varName.field.nested}}
 */
export function resolveTemplate(template: string, ctx: RunContext): string {
  return template.replace(/\{\{([^}]+)\}\}/g, (_match, path) => {
    const value = resolvePath(path.trim(), ctx);
    if (value === undefined || value === null) return "";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  });
}

export function resolveValue(template: string, ctx: RunContext): unknown {
  // Nếu toàn bộ string là 1 template expression → trả về value gốc (không stringify)
  const match = template.match(/^\{\{([^}]+)\}\}$/);
  if (match) return resolvePath(match[1].trim(), ctx);
  return resolveTemplate(template, ctx);
}

function resolvePath(path: string, ctx: RunContext): unknown {
  const parts = path.split(".");
  const root = parts[0];

  let value: unknown;
  if (root === "item")         value = ctx.currentItem;
  else if (root === "page")    return ctx.page;
  else if (root === "run")     value = { startedAt: Date.now(), runId: ctx.runId };
  else                         value = ctx.variables[root];

  for (let i = 1; i < parts.length; i++) {
    if (value == null || typeof value !== "object") return undefined;
    value = (value as Record<string, unknown>)[parts[i]];
  }
  return value;
}
```

### 2.2 Node Executors

**File:** `src/background/run-engine/executors/navigate.ts`

```typescript
import type { NavigateConfig, RunContext } from "../../../shared/types";
import { resolveTemplate } from "../context";

declare const activeTabId: number | null;

export async function executeNavigate(
  config: NavigateConfig,
  ctx: RunContext,
  tabId: number
): Promise<void> {
  const url = resolveTemplate(config.url, ctx);
  const timeoutMs = config.timeoutMs ?? 8000;
  const settleMs = config.settleMs ?? 300;

  // Navigate
  const currentTab = await chrome.tabs.get(tabId);
  if (currentTab.url !== url) {
    await chrome.tabs.update(tabId, { url });
    await waitTabLoad(tabId, timeoutMs);
  }

  // Wait for selector
  if (config.waitFor) {
    await waitForSelector(tabId, config.waitFor, timeoutMs);
  }

  await sleep(settleMs);
}

async function waitTabLoad(tabId: number, timeoutMs: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error(`Navigation timeout ${timeoutMs}ms`));
    }, timeoutMs);

    const listener = (id: number, info: chrome.tabs.TabChangeInfo) => {
      if (id === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function waitForSelector(tabId: number, selector: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const results = await chrome.scripting.executeScript<string[], boolean>({
      target: { tabId },
      func: (sel: string) => document.querySelector(sel) !== null,
      args: [selector],
    });
    if (results?.[0]?.result) return;
    await sleep(300);
  }
  // Không throw — cứ tiếp tục, chỉ warn
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
```

**File:** `src/background/run-engine/executors/extract.ts`

```typescript
import type { ExtractConfig, RunContext, ContentResponse } from "../../../shared/types";
import { GeminiClient } from "../../../shared/gemini";

export async function executeExtract(
  config: ExtractConfig,
  ctx: RunContext,
  tabId: number,
  gemini: GeminiClient
): Promise<unknown> {
  // 1. Gửi message đến content script lấy DOM
  let response: ContentResponse;
  try {
    response = await chrome.tabs.sendMessage(tabId, {
      type: "EXTRACT_DOM",
      selectors: config.selectors,
      highlightStyle: { color: "#3b82f6", effect: "glow", labelPosition: "top-left", showCount: true, opacity: 0.12 },
    }) as ContentResponse;
  } catch {
    // Reinject và retry
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content/content-script.js"] });
    await new Promise(r => setTimeout(r, 400));
    response = await chrome.tabs.sendMessage(tabId, {
      type: "EXTRACT_DOM",
      selectors: config.selectors,
      highlightStyle: { color: "#3b82f6", effect: "glow", labelPosition: "top-left", showCount: true, opacity: 0.12 },
    }) as ContentResponse;
  }

  if (response.type !== "DOM_RESULT") return null;

  // 2. Nếu không có prompt → trả về data thô
  if (!config.prompt) return response.data;

  // 3. Gọi Gemini
  const rawHtml = Object.entries(response.data)
    .map(([name, content]) =>
      `<!-- ${name} -->\n${Array.isArray(content) ? content.join("\n") : content}`
    )
    .join("\n\n");

  return await gemini.extract(rawHtml, config.prompt);
}
```

**File:** `src/background/run-engine/executors/condition.ts`

```typescript
import type { ConditionConfig, ConditionRule, RunContext } from "../../../shared/types";
import { resolveValue } from "../context";

export async function evaluateCondition(
  config: ConditionConfig,
  ctx: RunContext,
  tabId: number
): Promise<boolean> {
  const results = await Promise.all(
    config.rules.map((rule) => evaluateRule(rule, ctx, tabId))
  );

  return config.logic === "AND"
    ? results.every(Boolean)
    : results.some(Boolean);
}

async function evaluateRule(
  rule: ConditionRule,
  ctx: RunContext,
  tabId: number
): Promise<boolean> {
  if (rule.source === "url") {
    const [result] = await chrome.scripting.executeScript<[], string>({
      target: { tabId },
      func: () => window.location.href,
    });
    const url = result.result ?? "";
    return applyOp(url, rule.op, String(rule.value ?? ""));
  }

  if (rule.source === "dom") {
    const [result] = await chrome.scripting.executeScript<[string], boolean>({
      target: { tabId },
      func: (sel: string) => document.querySelector(sel) !== null,
      args: [rule.selector ?? ""],
    });
    const exists = result.result ?? false;
    return rule.op === "exists" ? exists : !exists;
  }

  // source === "data"
  const value = resolveValue(`{{${rule.path}}}`, ctx);
  return applyOp(value, rule.op, rule.value);
}

function applyOp(actual: unknown, op: ConditionRule["op"], expected: unknown): boolean {
  switch (op) {
    case "exists":      return actual !== undefined && actual !== null && actual !== "";
    case "not-exists":  return actual === undefined || actual === null || actual === "";
    case "contains":    return String(actual).includes(String(expected));
    case "not-contains": return !String(actual).includes(String(expected));
    case "equals":      return String(actual) === String(expected);
    case "gt":          return Number(actual) > Number(expected);
    case "lt":          return Number(actual) < Number(expected);
    default:            return false;
  }
}
```

**File:** `src/background/run-engine/executors/loop.ts`

```typescript
import type { LoopConfig, RunContext } from "../../../shared/types";
import { resolveValue } from "../context";

export function resolveLoopItems(config: LoopConfig, ctx: RunContext): unknown[] {
  const items = resolveValue(config.iterateOver, ctx);
  if (!Array.isArray(items)) {
    // Nếu là object có items field (từ Extract), thử lấy items
    if (items && typeof items === "object" && Array.isArray((items as Record<string, unknown>)["items"])) {
      return (items as Record<string, unknown>)["items"] as unknown[];
    }
    return [];
  }
  return items;
}

export function makeLoopContext(ctx: RunContext, item: unknown, index: number, itemVar = "item"): RunContext {
  return {
    ...ctx,
    currentItem: item,
    loopIndex: index,
    variables: {
      ...ctx.variables,
      [itemVar]: item,
      loopIndex: index,
    },
  };
}
```

**File:** `src/background/run-engine/executors/merge.ts`

```typescript
import type { MergeConfig, RunContext } from "../../../shared/types";
import { resolveValue } from "../context";

export function executeMerge(config: MergeConfig, ctx: RunContext): unknown {
  const objects = config.sources.map((src) => resolveValue(src, ctx));

  // Deep merge từ trái sang phải
  const result: Record<string, unknown> = {};
  for (const obj of objects) {
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      Object.assign(result, obj);
    }
  }
  return result;
}
```

**File:** `src/background/run-engine/executors/custom-js.ts`

```typescript
import type { CustomJsConfig, RunContext } from "../../../shared/types";

export async function executeCustomJs(
  config: CustomJsConfig,
  ctx: RunContext,
  tabId: number
): Promise<unknown> {
  // Serialize context variables để truyền vào script
  const serializedCtx = JSON.stringify({
    variables: ctx.variables,
    currentItem: ctx.currentItem,
    page: ctx.page,
  });

  const results = await chrome.scripting.executeScript<[string], unknown>({
    target: { tabId },
    func: (ctxJson: string, userCode: string) => {
      // eslint-disable-next-line no-new-func
      const fn = new Function("context", userCode);
      return fn(JSON.parse(ctxJson));
    },
    args: [serializedCtx, config.code],
  });

  return results?.[0]?.result ?? null;
}
```

### 2.3 WorkflowRunner — Core Engine

**File:** `src/background/run-engine/WorkflowRunner.ts`

```typescript
import type {
  Workflow, WorkflowNode, WorkflowEdge,
  RunContext, WorkflowRun, NodeRunState,
  NodeType,
  ExtractConfig, NavigateConfig, ConditionConfig,
  LoopConfig, MergeConfig, CustomJsConfig, OutputConfig,
  TriggerConfig,
} from "../../shared/types";
import type { StorageAdapter } from "../../shared/storage/adapter";
import { GeminiClient } from "../../shared/gemini";
import { executeNavigate } from "./executors/navigate";
import { executeExtract } from "./executors/extract";
import { evaluateCondition } from "./executors/condition";
import { resolveLoopItems, makeLoopContext } from "./executors/loop";
import { executeMerge } from "./executors/merge";
import { executeCustomJs } from "./executors/custom-js";
import { resolveTemplate } from "./context";

type BroadcastFn = (msg: object) => void;

export class WorkflowRunner {
  private stopRequested = false;

  constructor(
    private workflow: Workflow,
    private tabId: number,
    private storage: StorageAdapter,
    private gemini: GeminiClient,
    private broadcast: BroadcastFn
  ) {}

  stop() { this.stopRequested = true; }

  async run(resumeFromRunId?: string): Promise<void> {
    const runId = resumeFromRunId ?? crypto.randomUUID();

    const run: WorkflowRun = {
      runId,
      workflowId: this.workflow.id,
      workflowName: this.workflow.name,
      status: "running",
      startedAt: Date.now(),
      itemCount: 0,
    };
    await this.storage.saveRun(run);

    const ctx: RunContext = {
      runId,
      workflowId: this.workflow.id,
      variables: {},
      page: 1,
      logs: [],
    };

    // Resume: rebuild context từ saved states
    if (resumeFromRunId) {
      const states = await this.storage.getNodeStates(resumeFromRunId);
      for (const s of states.filter(s => s.status === "done")) {
        // Không rebuild variables vì không biết outputVar → giới hạn resume hiện tại
        // TODO: store outputVar trong NodeRunState
      }
    }

    try {
      // Tìm trigger node
      const triggerNode = this.workflow.nodes.find(n => n.type === "trigger");
      if (!triggerNode) throw new Error("No trigger node found");

      await this.executeNode(triggerNode, ctx, run);
    } catch (err) {
      run.status = "error";
      run.finishedAt = Date.now();
      await this.storage.saveRun(run);
      this.broadcast({ type: "RUN_ERROR", runId, message: (err as Error).message });
      return;
    }

    if (this.stopRequested) {
      run.status = "stopped";
    } else {
      run.status = "done";
    }
    run.finishedAt = Date.now();
    run.itemCount = (await this.storage.getItems(runId)).length;
    await this.storage.saveRun(run);
    this.broadcast({ type: "RUN_DONE", runId, itemCount: run.itemCount });
  }

  private async executeNode(
    node: WorkflowNode,
    ctx: RunContext,
    run: WorkflowRun
  ): Promise<void> {
    if (this.stopRequested) return;

    const state: NodeRunState = {
      runId: ctx.runId,
      nodeId: node.id,
      status: "running",
      startedAt: Date.now(),
    };
    await this.storage.saveNodeState(state);

    this.log(ctx, run, node.id, "info", `Executing: ${node.label}`);

    try {
      switch (node.type as NodeType) {
        case "trigger":
          await this.execTrigger(node, ctx);
          break;

        case "navigate": {
          const cfg = node.config as NavigateConfig;
          await executeNavigate(cfg, ctx, this.tabId);
          break;
        }

        case "extract": {
          const cfg = node.config as ExtractConfig;
          const result = await executeExtract(cfg, ctx, this.tabId, this.gemini);
          ctx.variables[cfg.outputVar] = result;
          this.log(ctx, run, node.id, "info", `Extracted → ${cfg.outputVar}`);
          break;
        }

        case "condition": {
          const cfg = node.config as ConditionConfig;
          const passed = await evaluateCondition(cfg, ctx, this.tabId);
          this.log(ctx, run, node.id, "info", `Condition: ${passed}`);
          // Lấy edge đúng handle
          const handle = passed ? "true" : "false";
          const nextEdge = this.getEdges(node.id).find(e => e.sourceHandle === handle || !e.sourceHandle);
          if (nextEdge) {
            const nextNode = this.getNode(nextEdge.target);
            if (nextNode) await this.executeNode(nextNode, ctx, run);
          }
          return; // Không follow default next
        }

        case "loop": {
          const cfg = node.config as LoopConfig;
          const items = resolveLoopItems(cfg, ctx);
          const itemVar = cfg.itemVar ?? "item";
          this.log(ctx, run, node.id, "info", `Loop: ${items.length} items`);

          const bodyEdge = this.getEdges(node.id).find(e => e.sourceHandle === "loop-body" || !e.sourceHandle);
          const doneEdge = this.getEdges(node.id).find(e => e.sourceHandle === "loop-done");

          for (let i = 0; i < items.length; i++) {
            if (this.stopRequested) break;
            const loopCtx = makeLoopContext(ctx, items[i], i, itemVar);
            if (bodyEdge) {
              const bodyNode = this.getNode(bodyEdge.target);
              if (bodyNode) await this.executeNode(bodyNode, loopCtx, run);
            }
            // Merge loopCtx variables về ctx sau mỗi iteration (accumulated items)
            // Items được lưu trực tiếp ở Output node
          }

          // Tiếp tục edge loop-done sau khi xong vòng lặp
          if (doneEdge) {
            const doneNode = this.getNode(doneEdge.target);
            if (doneNode) await this.executeNode(doneNode, ctx, run);
          }
          return;
        }

        case "merge": {
          const cfg = node.config as MergeConfig;
          const merged = executeMerge(cfg, ctx);
          ctx.variables[cfg.outputVar] = merged;
          break;
        }

        case "custom-js": {
          const cfg = node.config as CustomJsConfig;
          const result = await executeCustomJs(cfg, ctx, this.tabId);
          if (cfg.outputVar) ctx.variables[cfg.outputVar] = result;
          break;
        }

        case "output": {
          const cfg = node.config as OutputConfig;
          // Lưu tất cả variables vào run_items
          const outputData = { ...ctx.variables };
          if (ctx.currentItem) Object.assign(outputData, ctx.currentItem);
          await this.storage.appendItem(ctx.runId, outputData);
          run.itemCount++;
          this.broadcast({
            type: "RUN_PROGRESS",
            runId: ctx.runId,
            log: ctx.logs[ctx.logs.length - 1],
            itemCount: run.itemCount,
          });
          break;
        }
      }

      state.status = "done";
      state.finishedAt = Date.now();
      await this.storage.saveNodeState(state);

    } catch (err) {
      state.status = "error";
      state.error = (err as Error).message;
      state.finishedAt = Date.now();
      await this.storage.saveNodeState(state);
      this.log(ctx, run, node.id, "error", `Error: ${(err as Error).message}`);
      // Không throw — tiếp tục các node khác
    }

    // Follow các edges đi ra (mặc định)
    const outEdges = this.getEdges(node.id).filter(e => !e.sourceHandle || e.sourceHandle === "true");
    for (const edge of outEdges) {
      const next = this.getNode(edge.target);
      if (next) await this.executeNode(next, ctx, run);
    }
  }

  private async execTrigger(node: WorkflowNode, ctx: RunContext): Promise<void> {
    const cfg = node.config as TriggerConfig;
    if (cfg.mode === "url-list" && cfg.urls?.length) {
      // Stored vào context để Loop sau đó dùng
      ctx.variables["triggerUrls"] = cfg.urls;
    }
    // manual / repeat-last: không làm gì đặc biệt
  }

  private getEdges(sourceNodeId: string): WorkflowEdge[] {
    return this.workflow.edges.filter(e => e.source === sourceNodeId);
  }

  private getNode(id: string): WorkflowNode | undefined {
    return this.workflow.nodes.find(n => n.id === id);
  }

  private log(ctx: RunContext, run: WorkflowRun, nodeId: string, level: "info" | "warn" | "error", message: string) {
    const entry = { timestamp: Date.now(), level, nodeId, message };
    ctx.logs.push(entry);
    this.broadcast({ type: "RUN_PROGRESS", runId: ctx.runId, log: entry, itemCount: run.itemCount });
  }
}
```

### 2.4 Service Worker — wire up RunWorkflow

**File:** `src/background/service-worker.ts` — thêm vào message handler:

```typescript
// Thêm vào switch trong onMessage:
case "RUN_WORKFLOW": {
  sendResponse({ ok: true });
  const { workflowId } = message as { type: "RUN_WORKFLOW"; workflowId: string };
  await runWorkflow(workflowId);
  break;
}
case "STOP_RUN": {
  activeRunner?.stop();
  sendResponse({ ok: true });
  break;
}
case "GET_RUN": {
  const { runId } = message as { type: "GET_RUN"; runId: string };
  const run = await storage.getRun(runId);
  const items = await storage.getItems(runId);
  sendResponse({ run, items });
  break;
}
```

```typescript
// Thêm helper:
import { IndexedDBAdapter } from "../shared/storage/idb-adapter";
import { WorkflowRunner } from "./run-engine/WorkflowRunner";

const storage = new IndexedDBAdapter();
let activeRunner: WorkflowRunner | null = null;

async function runWorkflow(workflowId: string): Promise<void> {
  const workflow = await storage.getWorkflow(workflowId);
  if (!workflow) {
    broadcast({ type: "RUN_ERROR", runId: "?", message: `Workflow not found: ${workflowId}` });
    return;
  }

  await gemini.init();
  if (gemini.keyCount === 0) {
    broadcast({ type: "RUN_ERROR", runId: "?", message: "No API keys. Add keys in Settings." });
    return;
  }

  const allTabs = await chrome.tabs.query({ active: true });
  const tab = allTabs.find(t => t.url && !t.url.startsWith("chrome")) ?? allTabs[0];
  if (!tab?.id) {
    broadcast({ type: "RUN_ERROR", runId: "?", message: "No suitable tab found." });
    return;
  }

  activeRunner = new WorkflowRunner(workflow, tab.id, storage, gemini, broadcast);
  await activeRunner.run();
  activeRunner = null;
}
```

---

## Phase 3 — Editor UI (React Flow)

### 3.1 Dependencies React

```bash
npm install @xyflow/react  # React Flow v12 (mới nhất)
npm install @codemirror/view @codemirror/lang-javascript  # Custom JS editor
```

### 3.2 Editor Entry Point

**File:** `src/editor/editor.html`

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Workflow Editor</title>
  <link rel="stylesheet" href="editor.css" />
</head>
<body>
  <div id="root"></div>
  <script type="module" src="editor.js"></script>
</body>
</html>
```

**File:** `src/editor/editor.tsx`

```tsx
import React from "react";
import { createRoot } from "react-dom/client";
import { WorkflowEditorApp } from "./components/WorkflowEditorApp";
import "./editor.css";

createRoot(document.getElementById("root")!).render(<WorkflowEditorApp />);
```

### 3.3 Component Structure

**File:** `src/editor/components/WorkflowEditorApp.tsx`

```tsx
import React, { useState, useCallback } from "react";
import { ReactFlow, addEdge, useNodesState, useEdgesState, Controls, Background, MiniMap } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { NodePalette } from "./NodePalette";
import { ConfigPanel } from "./ConfigPanel";
import { RunBar } from "./RunBar";
import { nodeTypes } from "./nodes";
import type { WorkflowNode, WorkflowEdge, Workflow } from "../../shared/types";
import { IndexedDBAdapter } from "../../shared/storage/idb-adapter";

const storage = new IndexedDBAdapter();

export function WorkflowEditorApp() {
  const [nodes, setNodes, onNodesChange] = useNodesState<WorkflowNode[]>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<WorkflowEdge[]>([]);
  const [selectedNode, setSelectedNode] = useState<WorkflowNode | null>(null);
  const [workflowName, setWorkflowName] = useState("Untitled Workflow");
  const [workflowId] = useState(() => crypto.randomUUID());

  const onConnect = useCallback(
    (params: WorkflowEdge) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const onNodeClick = useCallback((_: React.MouseEvent, node: WorkflowNode) => {
    setSelectedNode(node);
  }, []);

  const updateNodeConfig = useCallback((nodeId: string, config: WorkflowNode["config"]) => {
    setNodes((nds) =>
      nds.map((n) => (n.id === nodeId ? { ...n, config } : n))
    );
  }, [setNodes]);

  const saveWorkflow = async () => {
    const workflow: Workflow = {
      id: workflowId,
      name: workflowName,
      version: "1.0",
      nodes: nodes as WorkflowNode[],
      edges: edges as WorkflowEdge[],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await storage.saveWorkflow(workflow);
    alert("Saved!");
  };

  const exportWorkflow = () => {
    const workflow = { id: workflowId, name: workflowName, version: "1.0", nodes, edges };
    const blob = new Blob([JSON.stringify(workflow, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${workflowName.replace(/\s+/g, "-")}.json`;
    a.click();
  };

  const importWorkflow = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wf: Workflow = JSON.parse(ev.target?.result as string);
        setNodes(wf.nodes as WorkflowNode[]);
        setEdges(wf.edges as WorkflowEdge[]);
        setWorkflowName(wf.name);
      } catch { alert("Invalid workflow JSON"); }
    };
    reader.readAsText(file);
  };

  const runWorkflow = () => {
    chrome.runtime.sendMessage({ type: "RUN_WORKFLOW", workflowId });
  };

  return (
    <div style={{ display: "flex", height: "100vh", flexDirection: "column" }}>
      {/* Top bar */}
      <RunBar
        name={workflowName}
        onNameChange={setWorkflowName}
        onSave={saveWorkflow}
        onExport={exportWorkflow}
        onImport={importWorkflow}
        onRun={runWorkflow}
      />

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Left palette */}
        <NodePalette onAddNode={(type) => {
          const id = `node_${Date.now()}`;
          setNodes((nds) => [...nds, {
            id,
            type,
            label: type,
            position: { x: 300, y: 200 },
            config: getDefaultConfig(type),
          } as unknown as WorkflowNode]);
        }} />

        {/* Canvas */}
        <div style={{ flex: 1 }}>
          <ReactFlow
            nodes={nodes as unknown[]}
            edges={edges as unknown[]}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
          >
            <Controls />
            <MiniMap />
            <Background />
          </ReactFlow>
        </div>

        {/* Right config panel */}
        {selectedNode && (
          <ConfigPanel
            node={selectedNode}
            onChange={(config) => updateNodeConfig(selectedNode.id, config)}
            onClose={() => setSelectedNode(null)}
          />
        )}
      </div>
    </div>
  );
}

function getDefaultConfig(type: string): WorkflowNode["config"] {
  switch (type) {
    case "trigger":   return { mode: "manual" };
    case "navigate":  return { url: "", waitFor: "", timeoutMs: 8000, settleMs: 300 };
    case "extract":   return { selectors: [], prompt: "", outputVar: "result" };
    case "condition": return { rules: [], logic: "AND" };
    case "loop":      return { iterateOver: "{{result.items}}", itemVar: "item" };
    case "merge":     return { sources: ["{{item}}", "{{detail}}"], outputVar: "merged" };
    case "custom-js": return { code: "// return value\nreturn context.variables;", outputVar: "" };
    case "output":    return { format: "json", saveToDb: true };
    default:          return {};
  }
}
```

### 3.4 Các Custom Node Components

**File:** `src/editor/components/nodes/index.ts`

```typescript
import { TriggerNode }   from "./TriggerNode";
import { NavigateNode }  from "./NavigateNode";
import { ExtractNode }   from "./ExtractNode";
import { ConditionNode } from "./ConditionNode";
import { LoopNode }      from "./LoopNode";
import { MergeNode }     from "./MergeNode";
import { CustomJsNode }  from "./CustomJsNode";
import { OutputNode }    from "./OutputNode";

export const nodeTypes = {
  trigger:    TriggerNode,
  navigate:   NavigateNode,
  extract:    ExtractNode,
  condition:  ConditionNode,
  loop:       LoopNode,
  merge:      MergeNode,
  "custom-js": CustomJsNode,
  output:     OutputNode,
};
```

Mỗi node component dùng pattern tương tự:

```tsx
// src/editor/components/nodes/NavigateNode.tsx
import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { NavigateConfig } from "../../../shared/types";

const COLOR = "#3b82f6"; // blue

export function NavigateNode({ data }: NodeProps) {
  const cfg = (data as { config: NavigateConfig }).config;
  return (
    <div style={{ background: "#eff6ff", border: `2px solid ${COLOR}`, borderRadius: 8, padding: "8px 12px", minWidth: 180 }}>
      <Handle type="target" position={Position.Left} />
      <div style={{ fontWeight: 600, color: COLOR, fontSize: 11, textTransform: "uppercase" }}>Navigate</div>
      <div style={{ fontSize: 12, color: "#374151", marginTop: 4, wordBreak: "break-all" }}>
        {cfg?.url ? cfg.url.slice(0, 40) + (cfg.url.length > 40 ? "…" : "") : "(no URL)"}
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
```

*(Các node khác theo cùng pattern, màu sắc khác nhau theo type)*

| Node | Màu |
|------|-----|
| Trigger | `#10b981` (green) |
| Navigate | `#3b82f6` (blue) |
| Extract | `#8b5cf6` (purple) |
| Condition | `#f59e0b` (amber) |
| Loop | `#06b6d4` (cyan) |
| Merge | `#6366f1` (indigo) |
| Custom JS | `#ef4444` (red) |
| Output | `#1f2937` (dark) |

### 3.5 ConfigPanel

**File:** `src/editor/components/ConfigPanel.tsx`

```tsx
import React from "react";
import type { WorkflowNode } from "../../shared/types";
import { NavigateConfigForm } from "./config-forms/NavigateConfigForm";
import { ExtractConfigForm }  from "./config-forms/ExtractConfigForm";
import { ConditionConfigForm } from "./config-forms/ConditionConfigForm";
import { LoopConfigForm }     from "./config-forms/LoopConfigForm";
import { MergeConfigForm }    from "./config-forms/MergeConfigForm";
import { CustomJsConfigForm } from "./config-forms/CustomJsConfigForm";

interface Props {
  node: WorkflowNode;
  onChange: (config: WorkflowNode["config"]) => void;
  onClose: () => void;
}

export function ConfigPanel({ node, onChange, onClose }: Props) {
  return (
    <div style={{ width: 320, background: "white", borderLeft: "1px solid #e5e7eb",
      padding: 16, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ textTransform: "capitalize" }}>{node.type} Config</strong>
        <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 18 }}>×</button>
      </div>

      {node.type === "navigate"  && <NavigateConfigForm  config={node.config as never} onChange={onChange} />}
      {node.type === "extract"   && <ExtractConfigForm   config={node.config as never} onChange={onChange} />}
      {node.type === "condition" && <ConditionConfigForm config={node.config as never} onChange={onChange} />}
      {node.type === "loop"      && <LoopConfigForm      config={node.config as never} onChange={onChange} />}
      {node.type === "merge"     && <MergeConfigForm     config={node.config as never} onChange={onChange} />}
      {node.type === "custom-js" && <CustomJsConfigForm  config={node.config as never} onChange={onChange} />}
    </div>
  );
}
```

---

## Phase 4 — Popup & Run Management

### 4.1 Popup chuyển sang React

**File:** `src/popup/popup.tsx`

```tsx
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";

// Tabs
type Tab = "run" | "results" | "settings";

function PopupApp() {
  const [tab, setTab] = useState<Tab>("run");
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [activeRun, setActiveRun] = useState<WorkflowRun | null>(null);
  const [logs, setLogs] = useState<RunLogEntry[]>([]);
  const [itemCount, setItemCount] = useState(0);

  useEffect(() => {
    loadWorkflows();
    // Listen to run progress
    const listener = (msg: MessageToPopup) => {
      if (msg.type === "RUN_PROGRESS") {
        setLogs(prev => [...prev.slice(-50), msg.log]);
        setItemCount(msg.itemCount);
      } else if (msg.type === "RUN_DONE") {
        setItemCount(msg.itemCount);
        setActiveRun(prev => prev ? { ...prev, status: "done" } : null);
      } else if (msg.type === "RUN_ERROR") {
        setLogs(prev => [...prev, { timestamp: Date.now(), level: "error", nodeId: "?", message: msg.message }]);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  async function loadWorkflows() {
    // Lấy workflows từ IndexedDB thông qua message đến service worker
    // hoặc import idb-adapter trực tiếp (popup không phải service worker)
    const { IndexedDBAdapter } = await import("../shared/storage/idb-adapter");
    const storage = new IndexedDBAdapter();
    setWorkflows(await storage.getWorkflows());
  }

  async function runWorkflow(workflowId: string) {
    setLogs([]);
    setItemCount(0);
    chrome.runtime.sendMessage({ type: "RUN_WORKFLOW", workflowId });
  }

  return (
    <div style={{ width: 400, minHeight: 300, fontFamily: "sans-serif" }}>
      {/* Header + tabs */}
      {/* ... render theo tab ... */}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<PopupApp />);
```

### 4.2 Run History & Resume

Popup hiện danh sách run với nút Resume:

```tsx
// Run list item
<div key={run.runId}>
  <span>{run.workflowName}</span>
  <span>{run.status} — {run.itemCount} items</span>
  {run.status !== "done" && (
    <button onClick={() => chrome.runtime.sendMessage({ type: "RESUME_RUN", runId: run.runId })}>
      Resume
    </button>
  )}
  <button onClick={() => exportItems(run.runId)}>Export</button>
</div>
```

---

## Phase 5 — Polish & Integration

### 5.1 Highlight Overlay tích hợp với WorkflowRunner

Trong `executeExtract`, thay vì hard-code highlight style, load từ settings:

```typescript
const settings = await storage.getSettings?.() ?? {};
const highlightStyle = { ...DEFAULT_HIGHLIGHT, ...(settings.highlight ?? {}) };
```

### 5.2 Element Picker trong ExtractConfigForm

```tsx
// ExtractConfigForm.tsx — nút Pick
<button onClick={async () => {
  const [tab] = await chrome.tabs.query({ active: true });
  if (!tab?.id) return;
  chrome.tabs.sendMessage(tab.id, { type: "START_ELEMENT_PICKER" });
  // Khi nhận ELEMENT_PICKED message
  const listener = (msg: ContentResponse) => {
    if (msg.type === "ELEMENT_PICKED") {
      // Thêm selector vào ExtractConfig
      onChange({ ...config, selectors: [...config.selectors, { name: "new", selector: msg.selector, multiple: false }] });
      chrome.runtime.onMessage.removeListener(listener);
    }
  };
  chrome.runtime.onMessage.addListener(listener);
}}>
  🎯 Pick Element
</button>
```

### 5.3 Error Handling đầy đủ

| Tình huống | Xử lý |
|------------|-------|
| Tab đóng giữa chừng | Catch lỗi, log `"Tab was closed"`, stop run |
| Node timeout | Log warn, tiếp tục node tiếp theo |
| Gemini 429 | Key rotation đã có sẵn |
| Loop item lỗi | Log error, skip item, tiếp tục item tiếp theo |
| Custom JS throw | Log error, `outputVar` = null, tiếp tục |

### 5.4 Workflow Templates

Cung cấp sẵn 2 workflow template có thể import:

**Template 1 — Basic 2-tier crawl:**
```json
{ "name": "2-Tier Product Crawl", "nodes": [...], "edges": [...] }
```

**Template 2 — Paginated list:**
```json
{ "name": "Paginated List Crawl", "nodes": [...], "edges": [...] }
```

---

## Thứ tự thực hiện chi tiết

```
Phase 1 (Day 1)
  ├── npm install react, idb, @xyflow/react
  ├── vite.config.ts — thêm react plugin + editor entry
  ├── src/shared/types.ts — append workflow types
  └── src/shared/storage/ — db.ts, adapter.ts, idb-adapter.ts

Phase 2 (Day 2-3)
  ├── src/background/run-engine/context.ts
  ├── src/background/run-engine/executors/ (6 files)
  ├── src/background/run-engine/WorkflowRunner.ts
  └── src/background/service-worker.ts — wire RUN_WORKFLOW message

Phase 3 (Day 4-6)
  ├── src/editor/editor.html + editor.tsx
  ├── src/editor/components/nodes/ (8 node components)
  ├── src/editor/components/ConfigPanel.tsx
  ├── src/editor/components/config-forms/ (6 forms)
  ├── src/editor/components/NodePalette.tsx
  └── src/editor/components/RunBar.tsx

Phase 4 (Day 7-8)
  ├── src/popup/popup.tsx — chuyển sang React
  ├── Run history + resume
  └── Export items từ IndexedDB

Phase 5 (Day 9-10)
  ├── Highlight overlay integration
  ├── Element Picker in ExtractConfigForm
  ├── Error handling review
  └── Workflow templates
```
