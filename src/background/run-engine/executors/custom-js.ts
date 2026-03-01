import type { CustomJsConfig, RunContext } from "../../../shared/types";
import { logInfo, logError } from "../context";

/**
 * Execute custom JavaScript in the context of the active tab's content script.
 * The code runs via chrome.scripting.executeScript.
 * Context variables are serialized and injected as `ctx` into the script scope.
 */
export async function executeCustomJs(
  config: CustomJsConfig,
  ctx: RunContext,
  tabId: number
): Promise<unknown> {
  logInfo(ctx, `Executing custom JS${config.outputVar ? ` → ${config.outputVar}` : ""}`);

  // Serialize context variables so they're available as `ctx` in the script
  const serializedVars = JSON.parse(JSON.stringify(ctx.variables)) as Record<string, unknown>;

  let result: unknown = null;
  try {
    const [scriptResult] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (vars: Record<string, unknown>, code: string) => {
        const ctx = vars; // eslint-disable-line @typescript-eslint/no-unused-vars
        // Use Function constructor to run the code with ctx in scope
        const fn = new Function("ctx", `"use strict";\n${code}`);
        return fn(ctx);
      },
      args: [serializedVars, config.code],
    });
    result = scriptResult?.result ?? null;
  } catch (err) {
    logError(ctx, `Custom JS error: ${String(err)}`);
    return null;
  }

  logInfo(ctx, `Custom JS returned: ${JSON.stringify(result)?.slice(0, 80)}`);
  return result;
}
