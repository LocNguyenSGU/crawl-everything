import { getDb } from "./db";
import type { StorageAdapter } from "./adapter";
import type { Workflow, WorkflowRun, NodeRunState } from "../types";

export class IndexedDBAdapter implements StorageAdapter {
  // ─── Workflows ────────────────────────────────────────────────────────────

  async getWorkflows(): Promise<Workflow[]> {
    const db = await getDb();
    return db.getAllFromIndex("workflows", "by-updatedAt");
  }

  async getWorkflow(id: string): Promise<Workflow | undefined> {
    const db = await getDb();
    return db.get("workflows", id);
  }

  async saveWorkflow(workflow: Workflow): Promise<void> {
    const db = await getDb();
    await db.put("workflows", workflow);
  }

  async deleteWorkflow(id: string): Promise<void> {
    const db = await getDb();
    await db.delete("workflows", id);
  }

  // ─── Runs ─────────────────────────────────────────────────────────────────

  async getRuns(workflowId?: string): Promise<WorkflowRun[]> {
    const db = await getDb();
    if (workflowId) {
      return db.getAllFromIndex("runs", "by-workflowId", workflowId);
    }
    return db.getAllFromIndex("runs", "by-startedAt");
  }

  async getRun(runId: string): Promise<WorkflowRun | undefined> {
    const db = await getDb();
    return db.get("runs", runId);
  }

  async saveRun(run: WorkflowRun): Promise<void> {
    const db = await getDb();
    await db.put("runs", run);
  }

  // ─── Node States ──────────────────────────────────────────────────────────

  async getNodeStates(runId: string): Promise<NodeRunState[]> {
    const db = await getDb();
    return db.getAllFromIndex("nodeStates", "by-runId", runId);
  }

  async saveNodeState(state: NodeRunState): Promise<void> {
    const db = await getDb();
    await db.put("nodeStates", state);
  }

  // ─── Items ────────────────────────────────────────────────────────────────

  async appendItem(runId: string, index: number, data: unknown): Promise<void> {
    const db = await getDb();
    await db.add("items", { runId, index, data });
  }

  async getItems(runId: string): Promise<unknown[]> {
    const db = await getDb();
    const records = await db.getAllFromIndex("items", "by-runId", runId);
    return records.map((r) => r.data);
  }
}
