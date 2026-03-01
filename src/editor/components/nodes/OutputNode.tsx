import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { OutputConfig } from "../../../shared/types";
import { nodeStyle, headerStyle, bodyStyle, handleStyle } from "./TriggerNode";

const COLOR = "#64748b";

export function OutputNode({ data, selected }: NodeProps) {
  const cfg = data as { config: OutputConfig; label: string };
  return (
    <div style={nodeStyle(COLOR, selected)}>
      <Handle type="target" position={Position.Top} style={handleStyle(COLOR)} />
      <div style={headerStyle(COLOR)}>
        <span>📤</span>
        <span>{cfg.label || "Output"}</span>
      </div>
      <div style={bodyStyle}>
        {cfg.config?.format ?? "json"}{cfg.config?.autoExport ? " · auto-export" : ""}
      </div>
    </div>
  );
}
