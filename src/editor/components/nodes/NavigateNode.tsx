import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { NavigateConfig } from "../../../shared/types";
import { nodeStyle, headerStyle, bodyStyle, handleStyle } from "./TriggerNode";

const COLOR = "#3b82f6";

export function NavigateNode({ data, selected }: NodeProps) {
  const cfg = data as { config: NavigateConfig; label: string };
  return (
    <div style={nodeStyle(COLOR, selected)}>
      <Handle type="target" position={Position.Top} style={handleStyle(COLOR)} />
      <div style={headerStyle(COLOR)}>
        <span>🔗</span>
        <span>{cfg.label || "Navigate"}</span>
      </div>
      <div style={bodyStyle}>{cfg.config?.url || "—"}</div>
      <Handle type="source" position={Position.Bottom} style={handleStyle(COLOR)} />
    </div>
  );
}
