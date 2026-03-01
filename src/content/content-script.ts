import type { MessageToContent, ContentResponse, SelectorConfig, HighlightStyle } from "../shared/types";

// ─── Context Guard ────────────────────────────────────────────────────────
// When the extension is rebuilt/reloaded, content scripts in open tabs get
// an invalidated context. Wrapping prevents "Extension context invalidated".
try {
  chrome.runtime.onMessage.addListener(
    (message: MessageToContent, _sender, sendResponse) => {
      switch (message.type) {
        case "EXTRACT_DOM":
          showExtractionOverlay(message.selectors, message.highlightStyle);
          sendResponse(extractDom(message.selectors));
          break;

        case "HIGHLIGHT_SELECTORS":
          showExtractionOverlay(message.selectors, message.highlightStyle);
          sendResponse({ type: "DOM_RESULT", data: {} });
          break;

        case "CLEAR_HIGHLIGHTS":
          clearAllHighlights();
          sendResponse({ type: "DOM_RESULT", data: {} });
          break;

        case "START_ELEMENT_PICKER":
          startPicker(sendResponse);
          return true; // async

        case "STOP_ELEMENT_PICKER":
          stopPicker();
          sendResponse({ ok: true } as unknown as ContentResponse);
          break;
      }
      return false;
    }
  );
} catch {
  // Extension context invalidated — exit silently.
}

// ─── DOM Extraction ───────────────────────────────────────────────────────

function extractDom(selectors: SelectorConfig[]): ContentResponse {
  const data: Record<string, string | string[]> = {};
  for (const cfg of selectors) {
    if (cfg.multiple) {
      data[cfg.name] = Array.from(document.querySelectorAll(cfg.selector)).map((el) => el.outerHTML);
    } else {
      const el = document.querySelector(cfg.selector);
      data[cfg.name] = el ? el.outerHTML : "";
    }
  }
  return { type: "DOM_RESULT", data };
}

// ─── Highlight Overlay ────────────────────────────────────────────────────

const OVERLAY_CLASS = "__cwl_overlay__";
const TOAST_ID = "__cwl_toast__";
let clearTimer: ReturnType<typeof setTimeout> | null = null;

function hexToRgb(hex: string): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

function injectStyles(color: string, opacity: number): void {
  document.getElementById("__cwl_styles__")?.remove();
  const rgb = hexToRgb(color);
  const style = document.createElement("style");
  style.id = "__cwl_styles__";
  style.textContent = `
    @keyframes __cwl_glow__ {
      0%,100% { box-shadow: 0 0 0 2px rgba(${rgb},1), 0 0 12px 4px rgba(${rgb},0.5); }
      50%      { box-shadow: 0 0 0 2px rgba(${rgb},1), 0 0 24px 10px rgba(${rgb},0.8); }
    }
    @keyframes __cwl_pulse__ {
      0%,100% { opacity: ${opacity}; transform: scale(1); }
      50%      { opacity: ${Math.min(opacity * 3, 0.7)}; transform: scale(1.01); }
    }
    @keyframes __cwl_scan__ {
      0%   { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }
    @keyframes __cwl_fadein__ {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .__cwl_glow__  { animation: __cwl_glow__ 1.2s ease-in-out infinite; }
    .__cwl_pulse__ { animation: __cwl_pulse__ 1.2s ease-in-out infinite; }
    .__cwl_scan__  {
      background: linear-gradient(90deg,
        transparent 0%, rgba(${rgb},0.5) 50%, transparent 100%) !important;
      background-size: 200% 100% !important;
      animation: __cwl_scan__ 1.4s linear infinite;
    }
    .__cwl_solid__ { /* static, no animation */ }
    .${OVERLAY_CLASS} {
      position: absolute;
      pointer-events: none;
      z-index: 2147483640;
      border-radius: 3px;
      transition: opacity 0.3s;
    }
    .__cwl_label__ {
      position: absolute;
      z-index: 2147483641;
      background: rgba(${rgb},0.92);
      color: #fff;
      font: 600 11px/1 -apple-system, sans-serif;
      padding: 2px 6px;
      border-radius: 3px;
      pointer-events: none;
      white-space: nowrap;
      box-shadow: 0 1px 4px rgba(0,0,0,0.3);
    }
    #${TOAST_ID} {
      position: fixed;
      bottom: 20px; right: 20px;
      z-index: 2147483647;
      background: rgba(17,24,39,0.92);
      color: #f9fafb;
      font: 13px/1.5 -apple-system, sans-serif;
      padding: 10px 16px;
      border-radius: 10px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      backdrop-filter: blur(6px);
      max-width: 320px;
      animation: __cwl_fadein__ 0.2s ease;
    }
  `;
  document.head.appendChild(style);
}

function showExtractionOverlay(selectors: SelectorConfig[], globalStyle: HighlightStyle): void {
  clearAllHighlights();
  injectStyles(globalStyle.color, globalStyle.opacity);

  const summary: string[] = [];

  for (const cfg of selectors) {
    const style: HighlightStyle = { ...globalStyle, ...(cfg.highlight ?? {}) };
    const elements = cfg.multiple
      ? Array.from(document.querySelectorAll<HTMLElement>(cfg.selector))
      : (() => {
          const el = document.querySelector<HTMLElement>(cfg.selector);
          return el ? [el] : [];
        })();

    if (elements.length === 0) continue;
    summary.push(`${cfg.name} ×${elements.length}`);
    elements.forEach((el, idx) => paintOverlay(el, cfg.name, idx, elements.length, style));
  }

  if (summary.length > 0) showToast(summary, globalStyle.color);

  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = setTimeout(clearAllHighlights, 3500);
}

function paintOverlay(
  el: HTMLElement,
  name: string,
  idx: number,
  total: number,
  style: HighlightStyle
): void {
  const rect = el.getBoundingClientRect();
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;

  const overlay = document.createElement("div");
  overlay.className = `${OVERLAY_CLASS} __cwl_${style.effect}__`;
  overlay.style.cssText = `
    top: ${rect.top + scrollY}px;
    left: ${rect.left + scrollX}px;
    width: ${rect.width}px;
    height: ${rect.height}px;
    background: rgba(${hexToRgb(style.color)},${style.opacity});
    border: 1.5px solid rgba(${hexToRgb(style.color)},0.7);
  `;
  document.body.appendChild(overlay);

  if (idx === 0) {
    const label = document.createElement("div");
    label.className = "__cwl_label__";
    label.textContent = `${name}${style.showCount && total > 1 ? ` ×${total}` : ""}`;

    const pos = style.labelPosition;
    if (pos === "center") {
      label.style.top = `${rect.top + scrollY + rect.height / 2 - 10}px`;
      label.style.left = `${rect.left + scrollX + rect.width / 2 - 30}px`;
    } else {
      const isTop = pos === "top-left" || pos === "top-right";
      const isRight = pos === "top-right";
      label.style.top = isTop ? `${rect.top + scrollY - 20}px` : `${rect.bottom + scrollY + 4}px`;
      label.style.left = isRight ? `${rect.right + scrollX - 80}px` : `${rect.left + scrollX}px`;
    }
    document.body.appendChild(label);
  }
}

function showToast(lines: string[], color: string): void {
  document.getElementById(TOAST_ID)?.remove();
  const toast = document.createElement("div");
  toast.id = TOAST_ID;
  const dot = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;vertical-align:middle;"></span>`;
  toast.innerHTML = `${dot}<strong>Extracting\u2026</strong><br>${lines.map((l) => `<span style="opacity:0.75">\u2022 ${l}</span>`).join("<br>")}`;
  document.body.appendChild(toast);
}

function clearAllHighlights(): void {
  document.querySelectorAll(`.${OVERLAY_CLASS}, .__cwl_label__`).forEach((el) => el.remove());
  document.getElementById(TOAST_ID)?.remove();
  if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
}

// ─── Element Picker ───────────────────────────────────────────────────────

let pickerActive = false;
let pickerOverlay: HTMLElement | null = null;
let highlightBox: HTMLElement | null = null;
let pickerSendResponse: ((response: ContentResponse) => void) | null = null;

function startPicker(sendResponse: (response: ContentResponse) => void): void {
  if (pickerActive) return;
  pickerActive = true;
  pickerSendResponse = sendResponse;

  highlightBox = document.createElement("div");
  highlightBox.id = "__crawler_highlight__";
  highlightBox.style.cssText = `
    position: fixed; pointer-events: none; z-index: 2147483647;
    border: 2px solid #3b82f6; background: rgba(59,130,246,0.1);
    border-radius: 3px; transition: all 60ms; box-sizing: border-box;
  `;
  document.body.appendChild(highlightBox);

  pickerOverlay = document.createElement("div");
  pickerOverlay.id = "__crawler_picker_hint__";
  pickerOverlay.style.cssText = `
    position: fixed; top: 8px; left: 50%; transform: translateX(-50%);
    z-index: 2147483647; background: #1e40af; color: white;
    padding: 6px 14px; border-radius: 20px; font-size: 13px;
    font-family: sans-serif; pointer-events: none;
  `;
  pickerOverlay.textContent = "\uD83C\uDFAF Click an element to select it. Press Esc to cancel.";
  document.body.appendChild(pickerOverlay);

  document.addEventListener("mouseover", onMouseOver, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKeyDown, true);
}

function stopPicker(): void {
  if (!pickerActive) return;
  pickerActive = false;
  pickerSendResponse = null;
  document.removeEventListener("mouseover", onMouseOver, true);
  document.removeEventListener("click", onClick, true);
  document.removeEventListener("keydown", onKeyDown, true);
  highlightBox?.remove(); highlightBox = null;
  pickerOverlay?.remove(); pickerOverlay = null;
}

function onMouseOver(e: MouseEvent): void {
  if (!highlightBox) return;
  const el = e.target as HTMLElement;
  if (el.id === "__crawler_highlight__" || el.id === "__crawler_picker_hint__") return;
  const rect = el.getBoundingClientRect();
  Object.assign(highlightBox.style, {
    top: `${rect.top}px`, left: `${rect.left}px`,
    width: `${rect.width}px`, height: `${rect.height}px`,
  });
}

function onClick(e: MouseEvent): void {
  e.preventDefault();
  e.stopPropagation();
  const el = e.target as HTMLElement;
  if (el.id === "__crawler_highlight__" || el.id === "__crawler_picker_hint__") return;
  if (pickerSendResponse) pickerSendResponse({ type: "ELEMENT_PICKED", selector: generateSelector(el) });
  stopPicker();
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    if (pickerSendResponse) pickerSendResponse({ type: "ERROR", message: "Picker cancelled" });
    stopPicker();
  }
}

// ─── CSS Selector Generator ───────────────────────────────────────────────

function generateSelector(el: HTMLElement): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const parts: string[] = [];
  let current: HTMLElement | null = el;
  while (current && current !== document.body && parts.length < 5) {
    let part = current.tagName.toLowerCase();
    const classes = Array.from(current.classList)
      .filter((c) => !["active", "hover", "focus", "selected", "open", "visible"].includes(c))
      .slice(0, 2);
    if (classes.length > 0) {
      part += "." + classes.map((c) => CSS.escape(c)).join(".");
    } else {
      const parent = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((s) => s.tagName === current!.tagName);
        if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      }
    }
    parts.unshift(part);
    current = current.parentElement as HTMLElement | null;
  }
  return parts.join(" > ");
}
