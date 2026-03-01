import React from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { CustomJsConfig } from "../../../shared/types";
import { nodeStyle, headerStyle, bodyStyle, handleStyle } from "./TriggerNode";

const COLOR = "#ef4444";

export function CustomJsNode({ data, selected }: NodeProps) {
  const cfg = data as { config: CustomJsConfig; label: string };
  const preview = cfg.config?.code?.split("\n")[0]?.slice(0, 30) ?? "—";
  return (
    <div style={nodeStyle(COLOR, selected)}>
      <Handle type="target" position={Position.Top} style={handleStyle(COLOR)} />
      <div style={headerStyle(COLOR)}>
        <span>⚡</span>
        <span>{cfg.label || "Custom JS"}</span>
      </div>
      <div style={{ ...bodyStyle, fontFamily: "monospace" }}>{preview}</div>
      <Handle type="source" position={Position.Bottom} style={handleStyle(COLOR)} />
    </div>
  );
}
