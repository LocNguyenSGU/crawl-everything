import React, { useRef } from "react";
import type { NodeType } from "../../shared/types";

interface Props {
  onDrop: (type: NodeType, position: { x: number; y: number }) => void;
}

const PALETTE_ITEMS: { type: NodeType; label: string; icon: string; color: string }[] = [
  { type: "trigger",   label: "Trigger",   icon: "▶",  color: "#10b981" },
  { type: "navigate",  label: "Navigate",  icon: "🔗", color: "#3b82f6" },
  { type: "extract",   label: "Extract",   icon: "📋", color: "#8b5cf6" },
  { type: "condition", label: "Condition", icon: "❓", color: "#f59e0b" },
  { type: "loop",      label: "Loop",      icon: "🔁", color: "#06b6d4" },
  { type: "merge",     label: "Merge",     icon: "⊕",  color: "#6366f1" },
  { type: "custom-js", label: "Custom JS", icon: "⚡", color: "#ef4444" },
  { type: "output",    label: "Output",    icon: "📤", color: "#64748b" },
];

export function NodePalette({ onDrop }: Props) {
  const nextPos = useRef({ x: 100, y: 100 });

  const handleClick = (type: NodeType) => {
    onDrop(type, { ...nextPos.current });
    nextPos.current = {
      x: nextPos.current.x + 20,
      y: nextPos.current.y + 20,
    };
  };

  return (
    <div
      style={{
        width: "120px",
        background: "#1e293b",
        borderRight: "1px solid #334155",
        padding: "12px 8px",
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        overflowY: "auto",
        flexShrink: 0,
      }}
    >
      <p
        style={{
          margin: "0 0 8px",
          fontSize: "10px",
          color: "#64748b",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          textAlign: "center",
        }}
      >
        Nodes
      </p>
      {PALETTE_ITEMS.map((item) => (
        <button
          key={item.type}
          onClick={() => handleClick(item.type)}
          title={`Add ${item.label} node`}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            background: "#0f172a",
            border: `1px solid ${item.color}44`,
            borderLeft: `3px solid ${item.color}`,
            borderRadius: "6px",
            padding: "6px 8px",
            color: "#f1f5f9",
            cursor: "pointer",
            fontSize: "12px",
            textAlign: "left",
            transition: "background 0.15s",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = "#1e293b";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = "#0f172a";
          }}
        >
          <span>{item.icon}</span>
          <span style={{ flex: 1 }}>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
