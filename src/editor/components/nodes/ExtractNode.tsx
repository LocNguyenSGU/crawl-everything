import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { ExtractConfig } from "../../../shared/types";
import { nodeStyle, headerStyle, bodyStyle, handleStyle } from "./TriggerNode";

const COLOR = "#8b5cf6";

export function ExtractNode({ data, selected }: NodeProps) {
  const cfg = data as { config: ExtractConfig; label: string };
  const count = cfg.config?.selectors?.length ?? 0;
  return (
    <div style={nodeStyle(COLOR, selected)}>
      <Handle type="target" position={Position.Top} style={handleStyle(COLOR)} />
      <div style={headerStyle(COLOR)}>
        <span>📋</span>
        <span>{cfg.label || "Extract"}</span>
      </div>
      <div style={bodyStyle}>
        {count} selector{count !== 1 ? "s" : ""} → {cfg.config?.outputVar || "?"}
      </div>
      <Handle type="source" position={Position.Bottom} style={handleStyle(COLOR)} />
    </div>
  );
}
