import type { MergeConfig, RunContext } from "../../../shared/types";
import { resolveValue } from "../context";

/**
 * Deep-merge multiple sources from the run context into a single object.
 * Later sources override earlier ones (left-to-right merge).
 */
export function executeMerge(config: MergeConfig, ctx: RunContext): unknown {
  const objects = config.sources.map((src) => resolveValue(src, ctx));

  let result: Record<string, unknown> = {};
  for (const obj of objects) {
    if (obj === null || obj === undefined) continue;
    if (typeof obj !== "object" || Array.isArray(obj)) {
      // If source is a scalar or array, just assign under a generic key
      result = { ...result, value: obj };
    } else {
      result = deepMerge(result, obj as Record<string, unknown>);
    }
  }
  return result;
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function deepMerge(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  const output = { ...target };
  for (const [key, val] of Object.entries(source)) {
    if (
      val !== null &&
      typeof val === "object" &&
      !Array.isArray(val) &&
      typeof output[key] === "object" &&
      output[key] !== null &&
      !Array.isArray(output[key])
    ) {
      output[key] = deepMerge(
        output[key] as Record<string, unknown>,
        val as Record<string, unknown>
      );
    } else {
      output[key] = val;
    }
  }
  return output;
}
