// ─── Recipe ───────────────────────────────────────────────────────────────

export type HighlightEffect = "glow" | "pulse" | "scan" | "solid";
export type LabelPosition = "top-left" | "top-right" | "bottom-left" | "center";

export interface HighlightStyle {
  color: string;              // hex color, e.g. "#3b82f6"
  effect: HighlightEffect;    // animation style
  labelPosition: LabelPosition;
  showCount: boolean;         // show "×12 items" badge on first element
  opacity: number;            // 0–1, fill opacity
}

export const DEFAULT_HIGHLIGHT: HighlightStyle = {
  color: "#3b82f6",
  effect: "glow",
  labelPosition: "top-left",
  showCount: true,
  opacity: 0.12,
};

export interface SelectorConfig {
  name: string;
  selector: string;
  multiple: boolean; // true = querySelectorAll, false = querySelector
  highlight?: Partial<HighlightStyle>; // per-selector override
}

export type PaginationConfig =
  | { type: "url-param"; param: string }
  | { type: "next-button"; selector: string };

export interface Recipe {
  id: string;
  name: string;
  urlPattern: string; // regex string
  selectors: SelectorConfig[];
  pagination: PaginationConfig;
  extractionPrompt: string;
  delayMs: number;
}

// ─── Crawl Session ────────────────────────────────────────────────────────

export type CrawlStatus = "running" | "paused" | "done" | "error" | "stopped";

export interface LogEntry {
  timestamp: number;
  level: "info" | "warn" | "error";
  message: string;
}

export interface ExtractedItem {
  page: number;
  url: string;
  data: unknown; // parsed JSON from LLM
  rawHtml?: string;
  extractedAt: number;
}

export interface CrawlSession {
  id: string;
  recipeName: string;
  recipeId: string;
  startedAt: number;
  status: CrawlStatus;
  currentPage: number;
  fromPage: number;
  toPage: number;
  items: ExtractedItem[];
  logs: LogEntry[];
}

// ─── Settings ─────────────────────────────────────────────────────────────

export interface Settings {
  apiKeys: string[];
  model: string;
  highlight: HighlightStyle; // global default highlight style
}

// ─── Messages ─────────────────────────────────────────────────────────────

export type MessageToBackground =
  | { type: "START_CRAWL"; recipeId: string; fromPage: number; toPage: number; delayMs: number }
  | { type: "STOP_CRAWL" }
  | { type: "GET_SESSION" }
  | { type: "EXPORT_DATA" };

export type MessageToContent =
  | { type: "EXTRACT_DOM"; selectors: SelectorConfig[]; highlightStyle: HighlightStyle }
  | { type: "HIGHLIGHT_SELECTORS"; selectors: SelectorConfig[]; highlightStyle: HighlightStyle }
  | { type: "CLEAR_HIGHLIGHTS" }
  | { type: "START_ELEMENT_PICKER" }
  | { type: "STOP_ELEMENT_PICKER" };

export type MessageToPopup =
  | { type: "PROGRESS"; session: CrawlSession }
  | { type: "CRAWL_DONE"; session: CrawlSession }
  | { type: "CRAWL_ERROR"; message: string };

export type ContentResponse =
  | { type: "DOM_RESULT"; data: Record<string, string | string[]> }
  | { type: "ELEMENT_PICKED"; selector: string }
  | { type: "ERROR"; message: string };

// ═══════════════════════════════════════════════════════════════════════════
// WORKFLOW ENGINE TYPES
// ═══════════════════════════════════════════════════════════════════════════

export type NodeType =
  | "trigger"
  | "navigate"
  | "extract"
  | "condition"
  | "loop"
  | "merge"
  | "custom-js"
  | "output";

// ─── Node Configs ──────────────────────────────────────────────────────────

export interface TriggerConfig {
  mode: "manual" | "url-list" | "repeat-last";
  urls?: string[]; // used when mode = "url-list"
}

export interface NavigateConfig {
  url: string;          // supports template: "{{item.href}}", "{{page}}"
  waitFor?: string;     // CSS selector to wait for after navigation
  timeoutMs?: number;   // default 8000
  settleMs?: number;    // extra delay after waitFor resolves (default 300)
}

export interface ExtractConfig {
  selectors: SelectorConfig[];
  prompt?: string;      // LLM extraction prompt (optional)
  outputVar: string;    // variable name to store results in RunContext
  linkField?: string;   // selector field containing href, used by Loop
}

export interface ConditionRule {
  source: "dom" | "url" | "data";
  selector?: string;    // CSS selector (when source = "dom")
  field?: string;       // data path like "items.length" (when source = "data")
  op: "exists" | "not-exists" | "equals" | "contains" | "gt" | "lt";
  value?: string | number;
}

export interface ConditionConfig {
  rules: ConditionRule[];
  logic: "and" | "or";
  // Node has 2 output handles: "true" and "false"
}

export interface LoopConfig {
  iterateOver: string;  // template pointing to array, e.g. "{{tier1.items}}"
  itemVar?: string;     // variable name for current item (default "item")
  concurrency?: number; // default 1 (sequential), expand later
}

export interface MergeConfig {
  sources: string[];    // ["{{item}}", "{{tier2}}"] — deep merge left to right
  outputVar: string;
}

export interface CustomJsConfig {
  code: string;         // runs in content script context
  outputVar?: string;   // if code returns value, store here
}

export interface OutputConfig {
  format: "json";
  filename?: string;    // supports templates: "{{workflow.name}}-{{runId}}"
  fields?: string[];    // filter fields to include; empty = all
  autoExport?: boolean; // auto-export file when done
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

// ─── Workflow Graph ────────────────────────────────────────────────────────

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
  sourceHandle?: string; // "true" | "false" for condition nodes
  label?: string;
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: number;
  updatedAt: number;
}

// ─── Run State ─────────────────────────────────────────────────────────────

export type RunStatus = "running" | "paused" | "done" | "error" | "stopped";
export type NodeRunStatus = "pending" | "running" | "done" | "error" | "skipped";

export interface RunContext {
  runId: string;
  workflowId: string;
  variables: Record<string, unknown>;
  status: RunStatus;
  currentNodeId?: string;
  logs: RunLogEntry[];
}

export interface RunLogEntry {
  timestamp: number;
  level: "info" | "warn" | "error";
  nodeId?: string;
  message: string;
}

export interface WorkflowRun {
  runId: string;
  workflowId: string;
  workflowName: string;
  startedAt: number;
  finishedAt?: number;
  status: RunStatus;
  error?: string;
  itemCount: number;
}

export interface NodeRunState {
  runId: string;
  nodeId: string;
  status: NodeRunStatus;
  startedAt?: number;
  finishedAt?: number;
  error?: string;
  output?: unknown;
}

// ─── Extended Messages ─────────────────────────────────────────────────────

export type WorkflowMessage =
  | { type: "RUN_WORKFLOW"; workflowId: string }
  | { type: "STOP_RUN"; runId: string }
  | { type: "GET_RUN"; runId: string };

export type RunProgressMessage =
  | { type: "RUN_PROGRESS"; run: WorkflowRun; nodeStates: NodeRunState[] }
  | { type: "RUN_DONE"; run: WorkflowRun }
  | { type: "RUN_ERROR"; runId: string; message: string };
