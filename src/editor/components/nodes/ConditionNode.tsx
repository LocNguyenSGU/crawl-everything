import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { ConditionConfig } from "../../../shared/types";
import { nodeStyle, headerStyle, bodyStyle, handleStyle } from "./TriggerNode";

const COLOR = "#f59e0b";

export function ConditionNode({ data, selected }: NodeProps) {
  const cfg = data as { config: ConditionConfig; label: string };
  return (
    <div style={nodeStyle(COLOR, selected)}>
      <Handle type="target" position={Position.Top} style={handleStyle(COLOR)} />
      <div style={headerStyle(COLOR)}>
        <span>❓</span>
        <span>{cfg.label || "Condition"}</span>
      </div>
      <div style={bodyStyle}>
        {cfg.config?.rules?.length ?? 0} rule(s) — {cfg.config?.logic ?? "and"}
      </div>
      {/* Two output handles: true (left) and false (right) */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="true"
        style={{ ...handleStyle("#10b981"), left: "30%" }}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="false"
        style={{ ...handleStyle("#ef4444"), left: "70%" }}
      />
      <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 14px 4px", fontSize: "10px", color: "#64748b" }}>
        <span style={{ color: "#10b981" }}>true</span>
        <span style={{ color: "#ef4444" }}>false</span>
      </div>
    </div>
  );
}
