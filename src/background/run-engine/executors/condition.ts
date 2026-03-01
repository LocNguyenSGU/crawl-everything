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
  return config.logic === "and" ? results.every(Boolean) : results.some(Boolean);
}

// ─── Internal ─────────────────────────────────────────────────────────────

async function evaluateRule(
  rule: ConditionRule,
  ctx: RunContext,
  tabId: number
): Promise<boolean> {
  if (rule.source === "url") {
    const [tab] = await chrome.tabs.query({ active: true });
    const url = tab?.url ?? "";
    return applyOp(url, rule.op, rule.value);
  }

  if (rule.source === "dom") {
    if (!rule.selector) return false;
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (sel: string) => !!document.querySelector(sel),
      args: [rule.selector],
    });
    const exists = result?.result === true;
    if (rule.op === "exists") return exists;
    if (rule.op === "not-exists") return !exists;
    if (exists && rule.selector) {
      const [textResult] = await chrome.scripting.executeScript({
        target: { tabId },
        func: (sel: string) => document.querySelector(sel)?.textContent?.trim() ?? "",
        args: [rule.selector],
      });
      return applyOp(textResult?.result ?? "", rule.op, rule.value);
    }
    return false;
  }

  if (rule.source === "data") {
    if (!rule.field) return false;
    const value = resolveValue(`{{${rule.field}}}`, ctx);
    return applyOp(value, rule.op, rule.value);
  }

  return false;
}

function applyOp(actual: unknown, op: ConditionRule["op"], expected: unknown): boolean {
  switch (op) {
    case "exists":     return actual !== undefined && actual !== null && actual !== "";
    case "not-exists": return actual === undefined || actual === null || actual === "";
    case "equals":     return String(actual) === String(expected);
    case "contains":   return String(actual).includes(String(expected));
    case "gt":         return Number(actual) > Number(expected);
    case "lt":         return Number(actual) < Number(expected);
    default:           return false;
  }
}
