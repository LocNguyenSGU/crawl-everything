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
