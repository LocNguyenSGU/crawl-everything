import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { MergeConfig } from "../../../shared/types";
import { nodeStyle, headerStyle, bodyStyle, handleStyle } from "./TriggerNode";

const COLOR = "#6366f1";

export function MergeNode({ data, selected }: NodeProps) {
  const cfg = data as { config: MergeConfig; label: string };
  return (
    <div style={nodeStyle(COLOR, selected)}>
      <Handle type="target" position={Position.Top} style={handleStyle(COLOR)} />
      <div style={headerStyle(COLOR)}>
        <span>⊕</span>
        <span>{cfg.label || "Merge"}</span>
      </div>
      <div style={bodyStyle}>→ {cfg.config?.outputVar || "?"}</div>
      <Handle type="source" position={Position.Bottom} style={handleStyle(COLOR)} />
    </div>
  );
}
