import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Workflow, WorkflowRun, NodeRunState } from "../types";

interface CrawlerDB extends DBSchema {
  workflows: {
    key: string;
    value: Workflow;
    indexes: { "by-updatedAt": number };
  };
  runs: {
    key: string;
    value: WorkflowRun;
    indexes: { "by-workflowId": string; "by-startedAt": number };
  };
  nodeStates: {
    key: [string, string]; // [runId, nodeId]
    value: NodeRunState;
    indexes: { "by-runId": string };
  };
  items: {
    key: number;
    value: { id?: number; runId: string; index: number; data: unknown };
    autoIncrement: true;
    indexes: { "by-runId": string };
  };
}

let _db: IDBPDatabase<CrawlerDB> | null = null;

export async function getDb(): Promise<IDBPDatabase<CrawlerDB>> {
  if (_db) return _db;
  _db = await openDB<CrawlerDB>("crawler-db", 1, {
    upgrade(db) {
      // workflows store
      const workflowStore = db.createObjectStore("workflows", { keyPath: "id" });
      workflowStore.createIndex("by-updatedAt", "updatedAt");

      // runs store
      const runsStore = db.createObjectStore("runs", { keyPath: "runId" });
      runsStore.createIndex("by-workflowId", "workflowId");
      runsStore.createIndex("by-startedAt", "startedAt");

      // nodeStates store
      const nodeStatesStore = db.createObjectStore("nodeStates", { keyPath: ["runId", "nodeId"] });
      nodeStatesStore.createIndex("by-runId", "runId");

      // items store
      const itemsStore = db.createObjectStore("items", { keyPath: "id", autoIncrement: true });
      itemsStore.createIndex("by-runId", "runId");
    },
  });
  return _db;
}
