import React, { useState, useCallback, useEffect } from "react";
import {
  ReactFlow,
  addEdge,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  MiniMap,
  type Connection,
  type NodeTypes,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { NodePalette } from "./NodePalette";
import { ConfigPanel } from "./ConfigPanel";
import { RunBar } from "./RunBar";
import { nodeTypes } from "./nodes";
import type { WorkflowNode, WorkflowEdge, Workflow, NodeType } from "../../shared/types";
import { IndexedDBAdapter } from "../../shared/storage/idb-adapter";
import TEMPLATES from "../templates.json";

const storage = new IndexedDBAdapter();

// Generate unique IDs
const uid = () => `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

export function WorkflowEditorApp() {
  const [nodes, setNodes, onNodesChange] = useNodesState<WorkflowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<WorkflowEdge>([]);
  const [selectedNode, setSelectedNode] = useState<WorkflowNode | null>(null);
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [workflowName, setWorkflowName] = useState("Untitled Workflow");
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [showWorkflowList, setShowWorkflowList] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  // Load saved workflows on mount
  useEffect(() => {
    storage.getWorkflows().then(setWorkflows).catch(console.error);
  }, []);

  // Connect two nodes with an edge
  const onConnect = useCallback(
    (connection: Connection) => {
      const newEdge: WorkflowEdge = {
        id: `edge-${Date.now()}`,
        source: connection.source!,
        target: connection.target!,
        sourceHandle: connection.sourceHandle ?? undefined,
      };
      setEdges((eds) => addEdge(newEdge, eds) as WorkflowEdge[]);
    },
    [setEdges]
  );

  // Add a new node by dropping from palette
  const onDropNode = useCallback(
    (type: NodeType, position: { x: number; y: number }) => {
      const newNode: WorkflowNode = {
        id: uid(),
        type,
        label: type.charAt(0).toUpperCase() + type.slice(1),
        position,
        config: getDefaultConfig(type),
      };
      setNodes((nds) => [...nds, newNode]);
    },
    [setNodes]
  );

  // Select node for config panel
  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: WorkflowNode) => {
      setSelectedNode(node);
    },
    []
  );

  // Update node config from ConfigPanel
  const onNodeConfigChange = useCallback(
    (updatedNode: WorkflowNode) => {
      setNodes((nds) =>
        nds.map((n) => (n.id === updatedNode.id ? updatedNode : n))
      );
      setSelectedNode(updatedNode);
    },
    [setNodes]
  );

  // Save workflow to IndexedDB
  const saveWorkflow = useCallback(async () => {
    const wf: Workflow = {
      id: workflow?.id ?? `wf-${Date.now()}`,
      name: workflowName,
      nodes,
      edges,
      createdAt: workflow?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    await storage.saveWorkflow(wf);
    setWorkflow(wf);
    setWorkflows(await storage.getWorkflows());
    setStatusMsg("Saved ✓");
    setTimeout(() => setStatusMsg(""), 2000);
  }, [workflow, workflowName, nodes, edges]);

  // Load workflow into canvas
  const loadWorkflow = useCallback((wf: Workflow) => {
    setWorkflow(wf);
    setWorkflowName(wf.name);
    setNodes(wf.nodes);
    setEdges(wf.edges);
    setShowWorkflowList(false);
  }, [setNodes, setEdges]);

  // New blank workflow
  const newWorkflow = useCallback(() => {
    setWorkflow(null);
    setWorkflowName("Untitled Workflow");
    setNodes([]);
    setEdges([]);
    setSelectedNode(null);
  }, [setNodes, setEdges]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        width: "100vw",
        background: "#0f172a",
        color: "#f1f5f9",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      {/* ─── Top Toolbar ─── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "8px 12px",
          background: "#1e293b",
          borderBottom: "1px solid #334155",
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: "18px" }}>⚙️</span>
        <input
          value={workflowName}
          onChange={(e) => setWorkflowName(e.target.value)}
          style={{
            background: "transparent",
            border: "none",
            color: "#f1f5f9",
            fontSize: "15px",
            fontWeight: 600,
            outline: "none",
            minWidth: "200px",
          }}
        />
        <button onClick={saveWorkflow} style={btnStyle("#3b82f6")}>💾 Save</button>
        <button onClick={newWorkflow} style={btnStyle("#475569")}>＋ New</button>
        <button
          onClick={() => setShowWorkflowList((v) => !v)}
          style={btnStyle("#6366f1")}
        >
          📂 Workflows ({workflows.length})
        </button>
        <button
          onClick={() => setShowTemplates((v) => !v)}
          style={btnStyle("#0891b2")}
        >
          📄 Templates
        </button>
        {statusMsg && (
          <span style={{ marginLeft: "8px", color: "#10b981", fontSize: "13px" }}>
            {statusMsg}
          </span>
        )}

        {/* RunBar on the right */}
        <div style={{ marginLeft: "auto" }}>
          <RunBar
            workflowId={workflow?.id ?? null}
            workflowName={workflowName}
            onSaveFirst={saveWorkflow}
          />
        </div>
      </div>

      {/* ─── Main area ─── */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden", position: "relative" }}>

        {/* Workflow list sidebar */}
        {showWorkflowList && (
          <div
            style={{
              width: "240px",
              background: "#1e293b",
              borderRight: "1px solid #334155",
              overflowY: "auto",
              padding: "12px",
              flexShrink: 0,
            }}
          >
            <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#94a3b8", textTransform: "uppercase" }}>
              Saved Workflows
            </p>
            {workflows.length === 0 && (
              <p style={{ color: "#475569", fontSize: "13px" }}>No saved workflows yet</p>
            )}
            {workflows.map((wf) => (
              <div
                key={wf.id}
                onClick={() => loadWorkflow(wf)}
                style={{
                  padding: "8px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  background: workflow?.id === wf.id ? "#334155" : "transparent",
                  marginBottom: "4px",
                  fontSize: "13px",
                }}
              >
                {wf.name}
              </div>
            ))}
          </div>
        )}

        {/* Templates sidebar */}
        {showTemplates && (
          <div
            style={{
              width: "240px",
              background: "#1e293b",
              borderRight: "1px solid #334155",
              overflowY: "auto",
              padding: "12px",
              flexShrink: 0,
            }}
          >
            <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#94a3b8", textTransform: "uppercase" }}>
              Templates
            </p>
            {(TEMPLATES as Workflow[]).map((tpl) => (
              <div
                key={tpl.id}
                style={{
                  padding: "8px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  background: "#0f172a",
                  marginBottom: "8px",
                  border: "1px solid #334155",
                }}
              >
                <div style={{ fontWeight: 600, fontSize: "13px", marginBottom: "4px" }}>{tpl.name}</div>
                <div style={{ fontSize: "11px", color: "#64748b", marginBottom: "8px" }}>{tpl.description}</div>
                <button
                  onClick={() => {
                    const wf: Workflow = {
                      ...tpl,
                      id: `wf-${Date.now()}`,
                      createdAt: Date.now(),
                      updatedAt: Date.now(),
                    };
                    loadWorkflow(wf);
                    setShowTemplates(false);
                  }}
                  style={btnStyle("#0891b2")}
                >
                  Use Template
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Node palette */}
        <NodePalette onDrop={onDropNode} />

        {/* React Flow canvas */}
        <div style={{ flex: 1, position: "relative" }}>
          <ReactFlow
            nodes={nodes}
            edges={edges as Edge[]}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick as (event: React.MouseEvent, node: unknown) => void}
            nodeTypes={nodeTypes as NodeTypes}
            fitView
            style={{ background: "#0f172a" }}
            deleteKeyCode="Delete"
          >
            <Controls />
            <MiniMap
              style={{ background: "#1e293b" }}
              nodeColor={(n) => NODE_COLORS[(n as WorkflowNode).type] ?? "#475569"}
            />
            <Background color="#334155" gap={20} />
          </ReactFlow>
        </div>

        {/* Config panel */}
        {selectedNode && (
          <ConfigPanel
            node={selectedNode}
            onChange={onNodeConfigChange}
            onClose={() => setSelectedNode(null)}
          />
        )}
      </div>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────

const NODE_COLORS: Record<string, string> = {
  trigger: "#10b981",
  navigate: "#3b82f6",
  extract: "#8b5cf6",
  condition: "#f59e0b",
  loop: "#06b6d4",
  merge: "#6366f1",
  "custom-js": "#ef4444",
  output: "#1f2937",
};

function getDefaultConfig(type: NodeType): WorkflowNode["config"] {
  switch (type) {
    case "trigger":    return { mode: "manual" };
    case "navigate":   return { url: "{{item.href}}", settleMs: 300 };
    case "extract":    return { selectors: [], outputVar: "items" };
    case "condition":  return { rules: [], logic: "and" };
    case "loop":       return { iterateOver: "{{items}}", itemVar: "item" };
    case "merge":      return { sources: ["{{item}}"], outputVar: "merged" };
    case "custom-js":  return { code: "// return value;" };
    case "output":     return { format: "json", autoExport: false };
  }
}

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

