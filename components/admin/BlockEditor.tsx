"use client";

import type { Block } from "@/lib/blog/types";

type Props = {
  block: Block;
  index: number;
  onChange: (block: Block) => void;
  onRemove: () => void;
};

export default function BlockEditor({ block, index, onChange, onRemove }: Props) {
  function setType(type: Block["type"]) {
    switch (type) {
      case "p":
        onChange({ type: "p", text: block.type === "p" ? block.text : "" });
        break;
      case "quote":
        onChange({
          type: "quote",
          text: block.type === "quote" ? block.text : "",
          cite: block.type === "quote" ? block.cite : "",
        });
        break;
      case "list":
        onChange({
          type: "list",
          items: block.type === "list" ? block.items : [{ lead: "", text: "" }],
        });
        break;
      case "steps":
        onChange({
          type: "steps",
          items: block.type === "steps" ? block.items : [{ title: "", text: "" }],
        });
        break;
    }
  }

  return (
    <div className="adm-panel">
      <div className="adm-panel-head">
        <h3>Block {index + 1}</h3>
        <button type="button" className="adm-ghost-btn" onClick={onRemove}>
          Remove block
        </button>
      </div>
      <div className="adm-field">
        <label>Type</label>
        <select value={block.type} onChange={(e) => setType(e.target.value as Block["type"])}>
          <option value="p">Paragraph</option>
          <option value="quote">Quote</option>
          <option value="list">List</option>
          <option value="steps">Steps</option>
        </select>
      </div>

      {block.type === "p" && (
        <div className="adm-field">
          <label>Text</label>
          <textarea value={block.text} onChange={(e) => onChange({ type: "p", text: e.target.value })} rows={4} />
        </div>
      )}

      {block.type === "quote" && (
        <>
          <div className="adm-field">
            <label>Quote</label>
            <textarea value={block.text} onChange={(e) => onChange({ ...block, text: e.target.value })} rows={3} />
          </div>
          <div className="adm-field">
            <label>Citation</label>
            <input value={block.cite} onChange={(e) => onChange({ ...block, cite: e.target.value })} />
          </div>
        </>
      )}

      {block.type === "list" &&
        block.items.map((item, i) => (
          <div key={i} className="adm-panel" style={{ marginBottom: 10 }}>
            <div className="adm-field">
              <label>Lead</label>
              <input
                value={item.lead}
                onChange={(e) => {
                  const items = [...block.items];
                  items[i] = { ...item, lead: e.target.value };
                  onChange({ type: "list", items });
                }}
              />
            </div>
            <div className="adm-field">
              <label>Text</label>
              <textarea
                value={item.text}
                rows={2}
                onChange={(e) => {
                  const items = [...block.items];
                  items[i] = { ...item, text: e.target.value };
                  onChange({ type: "list", items });
                }}
              />
            </div>
            <button
              type="button"
              className="adm-ghost-btn"
              onClick={() => onChange({ type: "list", items: block.items.filter((_, j) => j !== i) })}
            >
              Remove item
            </button>
          </div>
        ))}

      {block.type === "list" && (
        <button
          type="button"
          className="adm-ghost-btn"
          onClick={() => onChange({ type: "list", items: [...block.items, { lead: "", text: "" }] })}
        >
          Add list item
        </button>
      )}

      {block.type === "steps" &&
        block.items.map((item, i) => (
          <div key={i} className="adm-panel" style={{ marginBottom: 10 }}>
            <div className="adm-field">
              <label>Step title</label>
              <input
                value={item.title}
                onChange={(e) => {
                  const items = [...block.items];
                  items[i] = { ...item, title: e.target.value };
                  onChange({ type: "steps", items });
                }}
              />
            </div>
            <div className="adm-field">
              <label>Step text</label>
              <textarea
                value={item.text}
                rows={2}
                onChange={(e) => {
                  const items = [...block.items];
                  items[i] = { ...item, text: e.target.value };
                  onChange({ type: "steps", items });
                }}
              />
            </div>
            <button
              type="button"
              className="adm-ghost-btn"
              onClick={() => onChange({ type: "steps", items: block.items.filter((_, j) => j !== i) })}
            >
              Remove step
            </button>
          </div>
        ))}

      {block.type === "steps" && (
        <button
          type="button"
          className="adm-ghost-btn"
          onClick={() => onChange({ type: "steps", items: [...block.items, { title: "", text: "" }] })}
        >
          Add step
        </button>
      )}
    </div>
  );
}