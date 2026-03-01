import type { ExtractConfig, RunContext, ContentResponse } from "../../../shared/types";
import { GeminiClient } from "../../../shared/gemini";
import { logInfo, logWarn } from "../context";

export async function executeExtract(
  config: ExtractConfig,
  ctx: RunContext,
  tabId: number,
  gemini: GeminiClient
): Promise<unknown> {
  logInfo(ctx, `Extracting with ${config.selectors.length} selector(s) → var: ${config.outputVar}`);

  // 1. Send message to content script to extract DOM
  let response: ContentResponse;
  try {
    response = await chrome.tabs.sendMessage(tabId, {
      type: "EXTRACT_DOM",
      selectors: config.selectors,
      highlightStyle: {
        color: "#8b5cf6",
        effect: "glow",
        labelPosition: "top-left" as const,
        showCount: true,
        opacity: 0.12,
      },
    });
  } catch (err) {
    throw new Error(`Content script unreachable: ${String(err)}`);
  }

  if (response.type === "ERROR") {
    throw new Error(`DOM extraction failed: ${response.message}`);
  }

  if (response.type !== "DOM_RESULT") {
    throw new Error(`Unexpected content response: ${(response as { type: string }).type}`);
  }

  const domData = response.data;

  // 2. If there's a prompt, pass through Gemini
  if (config.prompt) {
    logInfo(ctx, `Running LLM extraction with prompt`);
    const rawHtml = JSON.stringify(domData);
    const result = await gemini.extract(rawHtml, config.prompt);
    logInfo(ctx, `LLM extraction complete`);
    return result;
  }

  // 3. Otherwise return raw DOM data
  logInfo(ctx, `DOM data: ${Object.entries(domData).map(([k, v]) => `${k}=${Array.isArray(v) ? v.length : 1}`).join(", ")}`);

  // If linkField is set and we have multiple selector results, map them to objects
  if (config.linkField) {
    const linkData = domData[config.linkField];
    if (Array.isArray(linkData)) {
      return linkData.map((href, i) => {
        const item: Record<string, unknown> = { href };
        for (const [key, val] of Object.entries(domData)) {
          if (key !== config.linkField) {
            item[key] = Array.isArray(val) ? val[i] : val;
          }
        }
        return item;
      });
    }
  }

  // Default: return as-is if single selector, or wrap multi-selector in array
  const keys = Object.keys(domData);
  if (keys.length === 1) {
    const val = domData[keys[0]!];
    if (Array.isArray(val)) return val;
  }

  // Multi-selector with no linkField — zip into array of objects
  const lengths = Object.values(domData).map((v) => (Array.isArray(v) ? v.length : 1));
  const maxLen = Math.max(...lengths);
  if (maxLen > 1) {
    return Array.from({ length: maxLen }, (_, i) => {
      const obj: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(domData)) {
        obj[k] = Array.isArray(v) ? v[i] : v;
      }
      return obj;
    });
  }

  return domData;
}
