import type { LoopConfig, RunContext } from "../../../shared/types";
import { resolveValue } from "../context";

/**
 * Resolve the items array from the loop config's `iterateOver` template.
 * Returns an empty array if the value is not iterable.
 */
export function resolveLoopItems(config: LoopConfig, ctx: RunContext): unknown[] {
  const items = resolveValue(config.iterateOver, ctx);
  if (!Array.isArray(items)) {
    console.warn(`[loop] iterateOver "${config.iterateOver}" resolved to non-array:`, typeof items);
    return [];
  }
  return items;
}

/**
 * Create a child RunContext for a single loop iteration.
 * Merges the loop item into variables under `itemVar` (default "item").
 */
export function makeLoopContext(
  ctx: RunContext,
  item: unknown,
  index: number,
  itemVar = "item"
): RunContext {
  return {
    ...ctx,
    variables: {
      ...ctx.variables,
      [itemVar]: item,
      [`${itemVar}Index`]: index,
    },
    // Each iteration shares the same logs array for consolidated view
    logs: ctx.logs,
  };
}
