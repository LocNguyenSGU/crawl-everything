import React, { useState, useEffect, useCallback } from "react";
import { createRoot } from "react-dom/client";
import type { Workflow, WorkflowRun } from "../shared/types";
import { IndexedDBAdapter } from "../shared/storage/idb-adapter";

const storage = new IndexedDBAdapter();

/**
 * Mount the React-powered Workflows panel into the given DOM element.
 * Called lazily when the user first clicks the "Workflows" tab.
 */
export function mountWorkflowsPanel(root: HTMLElement): void {
  createRoot(root).render(
    <React.StrictMode>
      <WorkflowsPanel />
    </React.StrictMode>
  );
}

// ─── Main component ───────────────────────────────────────────────────────

function WorkflowsPanel() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  // Load workflows on mount
  useEffect(() => {
    storage.getWorkflows().then(setWorkflows).catch(console.error);
  }, []);

  // Load run history when a workflow is selected
  useEffect(() => {
    if (selectedId) {
      storage.getRuns(selectedId).then((r) => setRuns(r.sort((a, b) => b.startedAt - a.startedAt))).catch(console.error);
    }
  }, [selectedId]);

  // Listen for run completion events
  useEffect(() => {
    const listener = (msg: unknown) => {
      if (!msg || typeof msg !== "object") return;
      const m = msg as Record<string, unknown>;
      if (m.type === "RUN_DONE" || m.type === "RUN_ERROR") {
        setRunningId(null);
        setActiveRunId(null);
        setStatus(m.type === "RUN_DONE" ? "✓ Done" : `✗ ${String(m.message ?? "Error")}`);
        if (selectedId) {
          storage.getRuns(selectedId).then((r) => setRuns(r.sort((a, b) => b.startedAt - a.startedAt))).catch(console.error);
        }
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [selectedId]);

  const runWorkflow = useCallback(async (id: string) => {
    setRunningId(id);
    setSelectedId(id);
    setStatus("Running…");
    try {
      await chrome.runtime.sendMessage({ type: "RUN_WORKFLOW", workflowId: id });
    } catch (err) {
      setRunningId(null);
      setStatus(`Error: ${String(err)}`);
    }
  }, []);

  const stopRun = useCallback(async () => {
    if (!activeRunId) return;
    await chrome.runtime.sendMessage({ type: "STOP_RUN", runId: activeRunId });
    setRunningId(null);
    setActiveRunId(null);
    setStatus("Stopped");
  }, [activeRunId]);

  const openEditor = () => chrome.runtime.openOptionsPage();

  const exportRun = async (run: WorkflowRun) => {
    const items = await storage.getItems(run.runId);
    const json = JSON.stringify(items, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${run.workflowName}-${run.runId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: "12px", fontFamily: "system-ui, sans-serif", fontSize: "13px", color: "#1e293b" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
        <strong>Workflows</strong>
        <button
          onClick={openEditor}
          style={btnStyle("#6366f1")}
        >
          Open Editor ↗
        </button>
      </div>

      {workflows.length === 0 && (
        <p style={{ color: "#64748b", textAlign: "center", marginTop: "24px" }}>
          No workflows yet.<br />
          <button onClick={openEditor} style={{ ...btnStyle("#6366f1"), marginTop: "8px" }}>
            Create one in Editor ↗
          </button>
        </p>
      )}

      {/* Workflow list */}
      {workflows.map((wf) => (
        <div
          key={wf.id}
          style={{
            border: `1px solid ${selectedId === wf.id ? "#6366f1" : "#e2e8f0"}`,
            borderRadius: "6px",
            padding: "8px",
            marginBottom: "6px",
            cursor: "pointer",
            background: selectedId === wf.id ? "#f0f4ff" : "#fff",
          }}
          onClick={() => setSelectedId((id) => (id === wf.id ? null : wf.id))}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ flex: 1, fontWeight: 500 }}>{wf.name}</span>
            {runningId === wf.id ? (
              <button onClick={(e) => { e.stopPropagation(); stopRun(); }} style={btnStyle("#ef4444")}>
                ⏹ Stop
              </button>
            ) : (
              <button
                onClick={(e) => { e.stopPropagation(); void runWorkflow(wf.id); }}
                style={btnStyle("#10b981")}
              >
                ▶ Run
              </button>
            )}
          </div>
          <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "2px" }}>
            {wf.nodes.length} nodes · {wf.edges.length} edges
          </div>
        </div>
      ))}

      {/* Status */}
      {status && (
        <div style={{ fontSize: "12px", color: "#475569", margin: "8px 0" }}>{status}</div>
      )}

      {/* Run history for selected workflow */}
      {selectedId && runs.length > 0 && (
        <div style={{ marginTop: "12px" }}>
          <strong style={{ fontSize: "12px", color: "#64748b" }}>Recent Runs</strong>
          {runs.slice(0, 10).map((run) => (
            <div
              key={run.runId}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "5px 0",
                borderBottom: "1px solid #f1f5f9",
                fontSize: "12px",
              }}
            >
              <span
                style={{
                  width: "7px",
                  height: "7px",
                  borderRadius: "50%",
                  background: STATUS_COLORS[run.status] ?? "#64748b",
                  flexShrink: 0,
                }}
              />
              <span style={{ flex: 1, color: "#334155" }}>
                {new Date(run.startedAt).toLocaleTimeString()} — {run.itemCount} items
              </span>
              {run.status === "done" && (
                <button
                  onClick={() => void exportRun(run)}
                  style={{ ...btnStyle("#6366f1"), padding: "2px 7px", fontSize: "11px" }}
                >
                  Export
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  done: "#10b981",
  running: "#3b82f6",
  error: "#ef4444",
  stopped: "#f59e0b",
};

function btnStyle(bg: string): React.CSSProperties {
  return {
    background: bg,
    color: "#fff",
    border: "none",
    borderRadius: "5px",
    padding: "4px 10px",
    fontSize: "12px",
    cursor: "pointer",
    fontWeight: 500,
  };
}
