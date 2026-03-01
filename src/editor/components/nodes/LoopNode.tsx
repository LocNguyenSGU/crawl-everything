import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { LoopConfig } from "../../../shared/types";
import { nodeStyle, headerStyle, bodyStyle, handleStyle } from "./TriggerNode";

const COLOR = "#06b6d4";

export function LoopNode({ data, selected }: NodeProps) {
  const cfg = data as { config: LoopConfig; label: string };
  return (
    <div style={nodeStyle(COLOR, selected)}>
      <Handle type="target" position={Position.Top} style={handleStyle(COLOR)} />
      <div style={headerStyle(COLOR)}>
        <span>🔁</span>
        <span>{cfg.label || "Loop"}</span>
      </div>
      <div style={bodyStyle}>{cfg.config?.iterateOver || "—"}</div>
      <Handle type="source" position={Position.Bottom} style={handleStyle(COLOR)} />
    </div>
  );
}
