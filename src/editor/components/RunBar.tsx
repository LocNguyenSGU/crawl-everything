import React, { useState, useEffect } from "react";
import type { WorkflowRun } from "../../shared/types";
import { IndexedDBAdapter } from "../../shared/storage/idb-adapter";

interface Props {
  workflowId: string | null;
  workflowName: string;
  onSaveFirst: () => Promise<void>;
}

const storage = new IndexedDBAdapter();

export function RunBar({ workflowId, onSaveFirst }: Props) {
  const [running, setRunning] = useState(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [recentRuns, setRecentRuns] = useState<WorkflowRun[]>([]);
  const [showRuns, setShowRuns] = useState(false);

  // Listen for run progress messages from service worker
  useEffect(() => {
    const listener = (msg: unknown) => {
      if (!msg || typeof msg !== "object") return;
      const m = msg as Record<string, unknown>;
      if (m.type === "RUN_DONE" || m.type === "RUN_ERROR") {
        setRunning(false);
        setActiveRunId(null);
        if (workflowId) {
          storage.getRuns(workflowId).then(setRecentRuns).catch(console.error);
        }
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [workflowId]);

  // Refresh run history when panel opens
  useEffect(() => {
    if (showRuns && workflowId) {
      storage.getRuns(workflowId).then(setRecentRuns).catch(console.error);
    }
  }, [showRuns, workflowId]);

  const handleRun = async () => {
    if (!workflowId) await onSaveFirst();
    if (!workflowId) return; // still no ID after save attempt

    setRunning(true);
    const response = await chrome.runtime.sendMessage<
      { type: string; workflowId: string },
      { ok: boolean; runId?: string }
    >({ type: "RUN_WORKFLOW", workflowId });
    if (response?.runId) setActiveRunId(response.runId);
  };

  const handleStop = async () => {
    if (!activeRunId) return;
    await chrome.runtime.sendMessage({ type: "STOP_RUN", runId: activeRunId });
    setRunning(false);
    setActiveRunId(null);
  };

  const exportRun = async (runId: string) => {
    const items = await storage.getItems(runId);
    const json = JSON.stringify(items, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `run-${runId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      {running ? (
        <button onClick={handleStop} style={btnStyle("#ef4444")}>
          ⏹ Stop
        </button>
      ) : (
        <button onClick={handleRun} style={btnStyle("#10b981")} disabled={!workflowId}>
          ▶ Run
        </button>
      )}

      <button
        onClick={() => setShowRuns((v) => !v)}
        style={btnStyle("#475569")}
        disabled={!workflowId}
      >
        📊 History
      </button>

      {/* Run history dropdown */}
      {showRuns && (
        <div
          style={{
            position: "absolute",
            top: "44px",
            right: "12px",
            width: "300px",
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: "8px",
            padding: "12px",
            zIndex: 1000,
            maxHeight: "400px",
            overflowY: "auto",
          }}
        >
          <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#94a3b8" }}>
            Run History
          </p>
          {recentRuns.length === 0 && (
            <p style={{ color: "#475569", fontSize: "13px" }}>No runs yet</p>
          )}
          {recentRuns
            .slice()
            .sort((a, b) => b.startedAt - a.startedAt)
            .map((run) => (
              <div
                key={run.runId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "6px 0",
                  borderBottom: "1px solid #334155",
                  fontSize: "12px",
                }}
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: STATUS_COLORS[run.status] ?? "#64748b",
                    flexShrink: 0,
                  }}
                />
                <span style={{ flex: 1, color: "#e2e8f0" }}>
                  {new Date(run.startedAt).toLocaleTimeString()} — {run.itemCount} items
                </span>
                <button
                  onClick={() => exportRun(run.runId)}
                  style={{ ...btnStyle("#6366f1"), padding: "2px 8px", fontSize: "11px" }}
                >
                  Export
                </button>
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
    borderRadius: "6px",
    padding: "5px 12px",
    fontSize: "13px",
    cursor: "pointer",
    fontWeight: 500,
  };
}
