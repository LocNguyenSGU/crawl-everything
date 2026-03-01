import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { TriggerConfig } from "../../../shared/types";

const COLOR = "#10b981";

export function TriggerNode({ data, selected }: NodeProps) {
  const cfg = (data as { config: TriggerConfig; label: string });
  return (
    <div style={nodeStyle(COLOR, selected)}>
      <div style={headerStyle(COLOR)}>
        <span>▶</span>
        <span>{cfg.label || "Trigger"}</span>
      </div>
      <div style={bodyStyle}>{cfg.config?.mode ?? "manual"}</div>
      <Handle type="source" position={Position.Bottom} style={handleStyle(COLOR)} />
    </div>
  );
}

export function nodeStyle(color: string, selected?: boolean): React.CSSProperties {
  return {
    background: "#1e293b",
    border: `2px solid ${selected ? color : color + "66"}`,
    borderRadius: "8px",
    minWidth: "160px",
    boxShadow: selected ? `0 0 0 2px ${color}44` : "none",
  };
}

export function headerStyle(color: string): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    padding: "6px 10px",
    background: color + "22",
    borderBottom: `1px solid ${color}44`,
    borderRadius: "6px 6px 0 0",
    fontSize: "12px",
    fontWeight: 600,
    color: "#f1f5f9",
  };
}

export const bodyStyle: React.CSSProperties = {
  padding: "6px 10px",
  fontSize: "11px",
  color: "#94a3b8",
  maxWidth: "180px",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

export function handleStyle(color: string): React.CSSProperties {
  return {
    background: color,
    border: "2px solid #0f172a",
    width: "10px",
    height: "10px",
  };
}
