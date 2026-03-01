import React from "react";
import type { WorkflowNode } from "../../shared/types";
import type {
  TriggerConfig,
  NavigateConfig,
  ExtractConfig,
  ConditionConfig,
  LoopConfig,
  MergeConfig,
  CustomJsConfig,
  OutputConfig,
} from "../../shared/types";

interface Props {
  node: WorkflowNode;
  onChange: (node: WorkflowNode) => void;
  onClose: () => void;
}

export function ConfigPanel({ node, onChange, onClose }: Props) {
  const updateConfig = (patch: Partial<WorkflowNode["config"]>) => {
    onChange({ ...node, config: { ...node.config, ...patch } as WorkflowNode["config"] });
  };

  const updateLabel = (label: string) => onChange({ ...node, label });

  return (
    <div
      style={{
        width: "280px",
        background: "#1e293b",
        borderLeft: "1px solid #334155",
        padding: "16px",
        overflowY: "auto",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        gap: "12px",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "13px", fontWeight: 600, color: "#94a3b8", textTransform: "uppercase" }}>
          {node.type}
        </span>
        <button
          onClick={onClose}
          style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: "16px" }}
        >
          ✕
        </button>
      </div>

      {/* Node label */}
      <label style={labelStyle}>
        Label
        <input
          value={node.label}
          onChange={(e) => updateLabel(e.target.value)}
          style={inputStyle}
        />
      </label>

      {/* Type-specific config */}
      {node.type === "trigger" && (
        <TriggerForm config={node.config as TriggerConfig} onChange={updateConfig} />
      )}
      {node.type === "navigate" && (
        <NavigateForm config={node.config as NavigateConfig} onChange={updateConfig} />
      )}
      {node.type === "extract" && (
        <ExtractForm config={node.config as ExtractConfig} onChange={updateConfig} />
      )}
      {node.type === "condition" && (
        <ConditionForm config={node.config as ConditionConfig} onChange={updateConfig} />
      )}
      {node.type === "loop" && (
        <LoopForm config={node.config as LoopConfig} onChange={updateConfig} />
      )}
      {node.type === "merge" && (
        <MergeForm config={node.config as MergeConfig} onChange={updateConfig} />
      )}
      {node.type === "custom-js" && (
        <CustomJsForm config={node.config as CustomJsConfig} onChange={updateConfig} />
      )}
      {node.type === "output" && (
        <OutputForm config={node.config as OutputConfig} onChange={updateConfig} />
      )}
    </div>
  );
}

// ─── Config Forms ──────────────────────────────────────────────────────────

function TriggerForm({ config, onChange }: { config: TriggerConfig; onChange: (p: Partial<TriggerConfig>) => void }) {
  return (
    <>
      <label style={labelStyle}>
        Mode
        <select
          value={config.mode}
          onChange={(e) => onChange({ mode: e.target.value as TriggerConfig["mode"] })}
          style={inputStyle}
        >
          <option value="manual">Manual</option>
          <option value="url-list">URL List</option>
          <option value="repeat-last">Repeat Last</option>
        </select>
      </label>
      {config.mode === "url-list" && (
        <label style={labelStyle}>
          URLs (one per line)
          <textarea
            value={config.urls?.join("\n") ?? ""}
            onChange={(e) => onChange({ urls: e.target.value.split("\n").filter(Boolean) })}
            style={{ ...inputStyle, height: "100px", resize: "vertical" }}
            placeholder="https://example.com/page/1&#10;https://example.com/page/2"
          />
        </label>
      )}
    </>
  );
}

function NavigateForm({ config, onChange }: { config: NavigateConfig; onChange: (p: Partial<NavigateConfig>) => void }) {
  return (
    <>
      <label style={labelStyle}>
        URL (supports {"{{templates}}"})
        <input
          value={config.url}
          onChange={(e) => onChange({ url: e.target.value })}
          style={inputStyle}
          placeholder="{{item.href}}"
        />
      </label>
      <label style={labelStyle}>
        Wait for selector (optional)
        <input
          value={config.waitFor ?? ""}
          onChange={(e) => onChange({ waitFor: e.target.value || undefined })}
          style={inputStyle}
          placeholder=".product-title"
        />
      </label>
      <label style={labelStyle}>
        Timeout ms
        <input
          type="number"
          value={config.timeoutMs ?? 8000}
          onChange={(e) => onChange({ timeoutMs: Number(e.target.value) })}
          style={inputStyle}
        />
      </label>
      <label style={labelStyle}>
        Settle ms
        <input
          type="number"
          value={config.settleMs ?? 300}
          onChange={(e) => onChange({ settleMs: Number(e.target.value) })}
          style={inputStyle}
        />
      </label>
    </>
  );
}

function ExtractForm({ config, onChange }: { config: ExtractConfig; onChange: (p: Partial<ExtractConfig>) => void }) {
  const addSelector = () => {
    onChange({
      selectors: [
        ...config.selectors,
        { name: `field${config.selectors.length + 1}`, selector: "", multiple: false },
      ],
    });
  };

  const removeSelector = (i: number) => {
    onChange({ selectors: config.selectors.filter((_, idx) => idx !== i) });
  };

  const updateSelector = (i: number, patch: Partial<(typeof config.selectors)[0]>) => {
    onChange({
      selectors: config.selectors.map((s, idx) => (idx === i ? { ...s, ...patch } : s)),
    });
  };

  return (
    <>
      <label style={labelStyle}>
        Output variable
        <input
          value={config.outputVar}
          onChange={(e) => onChange({ outputVar: e.target.value })}
          style={inputStyle}
          placeholder="items"
        />
      </label>
      <label style={labelStyle}>
        Link field (for loop)
        <input
          value={config.linkField ?? ""}
          onChange={(e) => onChange({ linkField: e.target.value || undefined })}
          style={inputStyle}
          placeholder="href"
        />
      </label>
      <label style={labelStyle}>
        LLM Prompt (optional)
        <textarea
          value={config.prompt ?? ""}
          onChange={(e) => onChange({ prompt: e.target.value || undefined })}
          style={{ ...inputStyle, height: "60px", resize: "vertical" }}
          placeholder="Extract product name and price as JSON..."
        />
      </label>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "12px", color: "#94a3b8" }}>Selectors</span>
        <button onClick={addSelector} style={{ ...smallBtn("#3b82f6") }}>+ Add</button>
      </div>

      {config.selectors.map((s, i) => (
        <div
          key={i}
          style={{ background: "#0f172a", borderRadius: "6px", padding: "8px", display: "flex", flexDirection: "column", gap: "4px" }}
        >
          <div style={{ display: "flex", gap: "4px" }}>
            <input
              value={s.name}
              onChange={(e) => updateSelector(i, { name: e.target.value })}
              style={{ ...inputStyle, flex: 1, fontSize: "11px" }}
              placeholder="name"
            />
            <button onClick={() => removeSelector(i)} style={{ ...smallBtn("#ef4444") }}>✕</button>
          </div>
          <input
            value={s.selector}
            onChange={(e) => updateSelector(i, { selector: e.target.value })}
            style={{ ...inputStyle, fontSize: "11px" }}
            placeholder=".css-selector"
          />
          <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "11px", color: "#94a3b8" }}>
            <input
              type="checkbox"
              checked={s.multiple}
              onChange={(e) => updateSelector(i, { multiple: e.target.checked })}
            />
            Multiple (querySelectorAll)
          </label>
        </div>
      ))}
    </>
  );
}

function ConditionForm({ config, onChange }: { config: ConditionConfig; onChange: (p: Partial<ConditionConfig>) => void }) {
  return (
    <>
      <label style={labelStyle}>
        Logic
        <select
          value={config.logic}
          onChange={(e) => onChange({ logic: e.target.value as "and" | "or" })}
          style={inputStyle}
        >
          <option value="and">AND (all rules)</option>
          <option value="or">OR (any rule)</option>
        </select>
      </label>
      <p style={{ fontSize: "12px", color: "#64748b", margin: 0 }}>
        {config.rules.length} rule(s) — use JSON editor for advanced config
      </p>
    </>
  );
}

function LoopForm({ config, onChange }: { config: LoopConfig; onChange: (p: Partial<LoopConfig>) => void }) {
  return (
    <>
      <label style={labelStyle}>
        Iterate over
        <input
          value={config.iterateOver}
          onChange={(e) => onChange({ iterateOver: e.target.value })}
          style={inputStyle}
          placeholder="{{items}}"
        />
      </label>
      <label style={labelStyle}>
        Item variable name
        <input
          value={config.itemVar ?? "item"}
          onChange={(e) => onChange({ itemVar: e.target.value })}
          style={inputStyle}
          placeholder="item"
        />
      </label>
    </>
  );
}

function MergeForm({ config, onChange }: { config: MergeConfig; onChange: (p: Partial<MergeConfig>) => void }) {
  return (
    <>
      <label style={labelStyle}>
        Sources (one per line, use {"{{templates}}"})
        <textarea
          value={config.sources.join("\n")}
          onChange={(e) => onChange({ sources: e.target.value.split("\n").filter(Boolean) })}
          style={{ ...inputStyle, height: "80px", resize: "vertical" }}
          placeholder={"{{item}}\n{{tier2}}"}
        />
      </label>
      <label style={labelStyle}>
        Output variable
        <input
          value={config.outputVar}
          onChange={(e) => onChange({ outputVar: e.target.value })}
          style={inputStyle}
          placeholder="merged"
        />
      </label>
    </>
  );
}

function CustomJsForm({ config, onChange }: { config: CustomJsConfig; onChange: (p: Partial<CustomJsConfig>) => void }) {
  return (
    <>
      <label style={labelStyle}>
        Output variable (optional)
        <input
          value={config.outputVar ?? ""}
          onChange={(e) => onChange({ outputVar: e.target.value || undefined })}
          style={inputStyle}
          placeholder="result"
        />
      </label>
      <label style={labelStyle}>
        Code (ctx = run variables)
        <textarea
          value={config.code}
          onChange={(e) => onChange({ code: e.target.value })}
          style={{
            ...inputStyle,
            height: "160px",
            resize: "vertical",
            fontFamily: "monospace",
            fontSize: "12px",
          }}
          placeholder={"// Access run variables via ctx\nreturn ctx.items?.length ?? 0;"}
        />
      </label>
    </>
  );
}

function OutputForm({ config, onChange }: { config: OutputConfig; onChange: (p: Partial<OutputConfig>) => void }) {
  return (
    <>
      <label style={labelStyle}>
        Filename (supports {"{{templates}}"})
        <input
          value={config.filename ?? ""}
          onChange={(e) => onChange({ filename: e.target.value || undefined })}
          style={inputStyle}
          placeholder="{{workflow.name}}-{{runId}}.json"
        />
      </label>
      <label style={labelStyle}>
        Fields to include (comma-separated, empty = all)
        <input
          value={config.fields?.join(", ") ?? ""}
          onChange={(e) =>
            onChange({
              fields: e.target.value
                .split(",")
                .map((f) => f.trim())
                .filter(Boolean),
            })
          }
          style={inputStyle}
          placeholder="name, price, url"
        />
      </label>
      <label style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "13px", color: "#94a3b8", cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={config.autoExport ?? false}
          onChange={(e) => onChange({ autoExport: e.target.checked })}
        />
        Auto-export when done
      </label>
    </>
  );
}

// ─── Shared styles ─────────────────────────────────────────────────────────

const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  fontSize: "12px",
  color: "#94a3b8",
};

const inputStyle: React.CSSProperties = {
  background: "#0f172a",
  border: "1px solid #334155",
  borderRadius: "4px",
  color: "#f1f5f9",
  padding: "5px 8px",
  fontSize: "13px",
  width: "100%",
  boxSizing: "border-box",
};

function smallBtn(bg: string): React.CSSProperties {
  return {
    background: bg,
    color: "#fff",
    border: "none",
    borderRadius: "4px",
    padding: "2px 8px",
    fontSize: "11px",
    cursor: "pointer",
  };
}
