import type { Workflow, WorkflowRun, NodeRunState } from "../types";

export interface StorageAdapter {
  // Workflows
  getWorkflows(): Promise<Workflow[]>;
  getWorkflow(id: string): Promise<Workflow | undefined>;
  saveWorkflow(workflow: Workflow): Promise<void>;
  deleteWorkflow(id: string): Promise<void>;

  // Runs
  getRuns(workflowId?: string): Promise<WorkflowRun[]>;
  getRun(runId: string): Promise<WorkflowRun | undefined>;
  saveRun(run: WorkflowRun): Promise<void>;

  // Node states
  getNodeStates(runId: string): Promise<NodeRunState[]>;
  saveNodeState(state: NodeRunState): Promise<void>;

  // Items
  appendItem(runId: string, index: number, data: unknown): Promise<void>;
  getItems(runId: string): Promise<unknown[]>;
}
