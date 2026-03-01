import type { RunContext } from "../../shared/types";

/**
 * Resolve template strings: "{{item.href}}" → actual value from RunContext variables.
 * Supports dot-notation: "{{tier1.items.0.href}}"
 */
export function resolveTemplate(template: string, ctx: RunContext): string {
  return template.replace(/\{\{([^}]+)\}\}/g, (_match, path) => {
    const value = resolvePath(path.trim(), ctx);
    if (value === undefined || value === null) return "";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  });
}

/**
 * If the entire string is a single template expression (e.g. "{{items}}"),
 * return the raw value (array/object) rather than stringifying it.
 */
export function resolveValue(template: string, ctx: RunContext): unknown {
  const singleMatch = template.match(/^\{\{([^}]+)\}\}$/);
  if (singleMatch) {
    return resolvePath(singleMatch[1].trim(), ctx);
  }
  return resolveTemplate(template, ctx);
}

function resolvePath(path: string, ctx: RunContext): unknown {
  const parts = path.split(".");
  // Allow accessing top-level context keys and nested paths
  let value: unknown = ctx.variables;
  for (const part of parts) {
    if (value === null || value === undefined) return undefined;
    if (typeof value === "object") {
      value = (value as Record<string, unknown>)[part];
    } else if (Array.isArray(value)) {
      value = (value as unknown[])[Number(part)];
    } else {
      return undefined;
    }
  }
  return value;
}

export function createRunContext(runId: string, workflowId: string): RunContext {
  return {
    runId,
    workflowId,
    variables: {},
    status: "running",
    logs: [],
  };
}

export function logInfo(ctx: RunContext, message: string, nodeId?: string): void {
  ctx.logs.push({ timestamp: Date.now(), level: "info", nodeId, message });
  console.log(`[run:${ctx.runId}] ${nodeId ? `[${nodeId}] ` : ""}${message}`);
}

export function logWarn(ctx: RunContext, message: string, nodeId?: string): void {
  ctx.logs.push({ timestamp: Date.now(), level: "warn", nodeId, message });
  console.warn(`[run:${ctx.runId}] ${nodeId ? `[${nodeId}] ` : ""}${message}`);
}

export function logError(ctx: RunContext, message: string, nodeId?: string): void {
  ctx.logs.push({ timestamp: Date.now(), level: "error", nodeId, message });
  console.error(`[run:${ctx.runId}] ${nodeId ? `[${nodeId}] ` : ""}${message}`);
}
