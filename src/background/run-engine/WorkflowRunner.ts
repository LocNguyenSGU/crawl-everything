import type {
  Workflow,
  WorkflowNode,
  WorkflowEdge,
  WorkflowRun,
  NodeRunState,
  RunContext,
  TriggerConfig,
  ExtractConfig,
  LoopConfig,
  MergeConfig,
  OutputConfig,
} from "../../shared/types";
import type { StorageAdapter } from "../../shared/storage/adapter";
import { GeminiClient } from "../../shared/gemini";
import { executeNavigate } from "./executors/navigate";
import { executeExtract } from "./executors/extract";
import { evaluateCondition } from "./executors/condition";
import { resolveLoopItems, makeLoopContext } from "./executors/loop";
import { executeMerge } from "./executors/merge";
import { executeCustomJs } from "./executors/custom-js";
import { createRunContext, logInfo, logWarn, logError } from "./context";

type BroadcastFn = (msg: object) => void;

export class WorkflowRunner {
  private stopRequested = false;
  private runId: string;
  private workflow: Workflow;
  private storage: StorageAdapter;
  private gemini: GeminiClient;
  private broadcast: BroadcastFn;
  private tabId: number;

  constructor(
    workflow: Workflow,
    tabId: number,
    storage: StorageAdapter,
    gemini: GeminiClient,
    broadcast: BroadcastFn
  ) {
    this.workflow = workflow;
    this.tabId = tabId;
    this.storage = storage;
    this.gemini = gemini;
    this.broadcast = broadcast;
    this.runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  stop(): void {
    this.stopRequested = true;
  }

  get currentRunId(): string {
    return this.runId;
  }

  // ─── Entry point ─────────────────────────────────────────────────────────

  async execute(): Promise<void> {
    const run = this.initRun();
    await this.storage.saveRun(run);

    const ctx = createRunContext(this.runId, this.workflow.id);
    logInfo(ctx, `Starting workflow: "${this.workflow.name}"`);

    try {
      // Find trigger node
      const triggerNode = this.workflow.nodes.find((n) => n.type === "trigger");
      if (!triggerNode) throw new Error("Workflow has no trigger node");

      await this.executeNode(triggerNode, ctx);

      run.status = "done";
      run.finishedAt = Date.now();
      logInfo(ctx, `Workflow completed successfully`);
    } catch (err) {
      run.status = this.stopRequested ? "stopped" : "error";
      run.error = String(err);
      run.finishedAt = Date.now();
      logError(ctx, `Workflow error: ${String(err)}`);
      this.broadcast({ type: "RUN_ERROR", runId: this.runId, message: String(err) });
    }

    // Count items
    const items = await this.storage.getItems(this.runId);
    run.itemCount = items.length;
    await this.storage.saveRun(run);

    this.broadcast({ type: "RUN_DONE", run });
  }

  // ─── Node dispatch ────────────────────────────────────────────────────────

  private async executeNode(node: WorkflowNode, ctx: RunContext): Promise<void> {
    if (this.stopRequested) return;

    // Update node state to running
    const nodeState: NodeRunState = {
      runId: this.runId,
      nodeId: node.id,
      status: "running",
      startedAt: Date.now(),
    };
    await this.storage.saveNodeState(nodeState);
    ctx.currentNodeId = node.id;

    this.broadcastProgress(ctx);

    try {
      await this.runNodeLogic(node, ctx);
      nodeState.status = "done";
      nodeState.finishedAt = Date.now();
    } catch (err) {
      nodeState.status = "error";
      nodeState.error = String(err);
      nodeState.finishedAt = Date.now();
      await this.storage.saveNodeState(nodeState);
      throw err;
    }

    await this.storage.saveNodeState(nodeState);
    this.broadcastProgress(ctx);

    // Traverse outgoing edges (excluding condition branches — handled in runNodeLogic)
    if (node.type !== "condition") {
      await this.traverseEdges(node.id, ctx);
    }
  }

  // ─── Node implementations ─────────────────────────────────────────────────

  private async runNodeLogic(node: WorkflowNode, ctx: RunContext): Promise<void> {
    switch (node.type) {
      case "trigger":
        await this.executeTrigger(node, ctx);
        break;

      case "navigate":
        await executeNavigate(node.config as Parameters<typeof executeNavigate>[0], ctx, this.tabId);
        break;

      case "extract": {
        const cfg = node.config as ExtractConfig;
        const result = await executeExtract(cfg, ctx, this.tabId, this.gemini);
        ctx.variables[cfg.outputVar] = result;
        logInfo(ctx, `Extracted → ${cfg.outputVar}: ${JSON.stringify(result)?.slice(0, 80)}`);
        break;
      }

      case "condition":
        await this.executeConditionNode(node, ctx);
        break;

      case "loop":
        await this.executeLoopNode(node, ctx);
        break;

      case "merge": {
        const cfg = node.config as MergeConfig;
        const result = executeMerge(cfg, ctx);
        ctx.variables[cfg.outputVar] = result;
        break;
      }

      case "custom-js": {
        const cfg = node.config as { code: string; outputVar?: string };
        const result = await executeCustomJs(cfg, ctx, this.tabId);
        if (cfg.outputVar) ctx.variables[cfg.outputVar] = result;
        break;
      }

      case "output":
        await this.executeOutputNode(node, ctx);
        break;

      default:
        logWarn(ctx, `Unknown node type: ${(node as WorkflowNode).type}`);
    }
  }

  // ─── Trigger ──────────────────────────────────────────────────────────────

  private async executeTrigger(node: WorkflowNode, ctx: RunContext): Promise<void> {
    const cfg = node.config as TriggerConfig;
    logInfo(ctx, `Trigger mode: ${cfg.mode}`);

    if (cfg.mode === "url-list" && cfg.urls?.length) {
      // Navigate to first URL; loop will handle the rest if needed
      const firstUrl = cfg.urls[0]!;
      await executeNavigate(
        { url: firstUrl, settleMs: 500 },
        ctx,
        this.tabId
      );
      ctx.variables["triggerUrls"] = cfg.urls;
    }
    // "manual" and "repeat-last" — just start from current tab
  }

  // ─── Condition ────────────────────────────────────────────────────────────

  private async executeConditionNode(node: WorkflowNode, ctx: RunContext): Promise<void> {
    const cfg = node.config as Parameters<typeof evaluateCondition>[0];
    const result = await evaluateCondition(cfg, ctx, this.tabId);
    logInfo(ctx, `Condition result: ${result}`);

    const outgoingEdges = this.getOutgoingEdges(node.id);
    const branchEdges = outgoingEdges.filter((e) =>
      result ? e.sourceHandle === "true" : e.sourceHandle === "false"
    );

    for (const edge of branchEdges) {
      const nextNode = this.workflow.nodes.find((n) => n.id === edge.target);
      if (nextNode) await this.executeNode(nextNode, ctx);
    }
  }

  // ─── Loop ─────────────────────────────────────────────────────────────────

  private async executeLoopNode(node: WorkflowNode, ctx: RunContext): Promise<void> {
    const cfg = node.config as LoopConfig;
    const items = resolveLoopItems(cfg, ctx);
    logInfo(ctx, `Loop over ${items.length} items`);

    const outgoingEdges = this.getOutgoingEdges(node.id);

    for (let i = 0; i < items.length; i++) {
      if (this.stopRequested) break;

      const loopCtx = makeLoopContext(ctx, items[i], i, cfg.itemVar ?? "item");
      logInfo(loopCtx, `Loop item ${i + 1}/${items.length}`);

      for (const edge of outgoingEdges) {
        const nextNode = this.workflow.nodes.find((n) => n.id === edge.target);
        if (nextNode) {
          try {
            await this.executeNodeInLoop(nextNode, loopCtx);
          } catch (err) {
            logError(loopCtx, `Loop item ${i} error: ${String(err)}`);
            // Continue with next item
          }
        }
      }

      // Merge loop results back into parent context
      ctx.variables = { ...ctx.variables, ...loopCtx.variables };
    }
  }

  /**
   * Execute a node within a loop context, collecting all downstream nodes
   * until we hit a node that connects outside the loop's subgraph.
   */
  private async executeNodeInLoop(node: WorkflowNode, ctx: RunContext): Promise<void> {
    await this.runNodeLogic(node, ctx);
    if (node.type !== "condition") {
      await this.traverseEdges(node.id, ctx);
    }
  }

  // ─── Output ───────────────────────────────────────────────────────────────

  private async executeOutputNode(node: WorkflowNode, ctx: RunContext): Promise<void> {
    const cfg = node.config as OutputConfig;

    // Collect all data from context variables
    // Gather all array values as output items
    let items: unknown[] = [];
    for (const val of Object.values(ctx.variables)) {
      if (Array.isArray(val) && val.length > 0) {
        items = val;
        break;
      }
    }

    // Filter fields if specified
    if (cfg.fields?.length && Array.isArray(items)) {
      items = items.map((item) => {
        if (typeof item !== "object" || item === null) return item;
        const filtered: Record<string, unknown> = {};
        for (const f of cfg.fields!) {
          filtered[f] = (item as Record<string, unknown>)[f];
        }
        return filtered;
      });
    }

    logInfo(ctx, `Output: ${items.length} items`);

    // Persist items to IndexedDB
    for (let i = 0; i < items.length; i++) {
      await this.storage.appendItem(this.runId, i, items[i]);
    }

    // Auto-export if requested
    if (cfg.autoExport) {
      await this.exportItems(items, cfg);
    }
  }

  private async exportItems(items: unknown[], cfg: OutputConfig): Promise<void> {
    const json = JSON.stringify(items, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const filename = cfg.filename
      ? cfg.filename
          .replace("{{workflow.name}}", this.workflow.name)
          .replace("{{runId}}", this.runId)
      : `${this.workflow.name}-${this.runId}.json`;

    await chrome.downloads.download({ url, filename, saveAs: false });
    URL.revokeObjectURL(url);
    logInfo(
      createRunContext(this.runId, this.workflow.id),
      `Exported ${items.length} items → ${filename}`
    );
  }

  // ─── Edge traversal ───────────────────────────────────────────────────────

  private async traverseEdges(nodeId: string, ctx: RunContext): Promise<void> {
    const edges = this.getOutgoingEdges(nodeId);
    for (const edge of edges) {
      if (this.stopRequested) break;
      const nextNode = this.workflow.nodes.find((n) => n.id === edge.target);
      if (nextNode) {
        await this.executeNode(nextNode, ctx);
      }
    }
  }

  private getOutgoingEdges(nodeId: string): WorkflowEdge[] {
    return this.workflow.edges.filter((e) => e.source === nodeId);
  }

  // ─── Broadcast helpers ────────────────────────────────────────────────────

  private broadcastProgress(ctx: RunContext): void {
    const run = this.buildRunSnapshot(ctx);
    this.broadcast({ type: "RUN_PROGRESS", run });
  }

  private buildRunSnapshot(ctx: RunContext): WorkflowRun {
    return {
      runId: this.runId,
      workflowId: this.workflow.id,
      workflowName: this.workflow.name,
      startedAt: Date.now(),
      status: ctx.status,
      itemCount: 0,
    };
  }

  private initRun(): WorkflowRun {
    return {
      runId: this.runId,
      workflowId: this.workflow.id,
      workflowName: this.workflow.name,
      startedAt: Date.now(),
      status: "running",
      itemCount: 0,
    };
  }
}
