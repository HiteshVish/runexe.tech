"use client";

import type { Reference } from "@/lib/blog/types";

type Props = {
  references: Reference[] | undefined;
  onChange: (references: Reference[] | undefined) => void;
};

export default function ReferencesEditor({ references, onChange }: Props) {
  const list = references ?? [];

  return (
    <div>
      <h2 className="adm-section-title">References (optional)</h2>
      {list.map((ref, i) => (
        <div key={i} className="adm-panel">
          <div className="adm-row adm-row--3">
            <div className="adm-field">
              <label>Source</label>
              <input
                value={ref.source}
                onChange={(e) => {
                  const next = [...list];
                  next[i] = { ...ref, source: e.target.value };
                  onChange(next);
                }}
              />
            </div>
            <div className="adm-field">
              <label>Title</label>
              <input
                value={ref.title}
                onChange={(e) => {
                  const next = [...list];
                  next[i] = { ...ref, title: e.target.value };
                  onChange(next);
                }}
              />
            </div>
            <div className="adm-field">
              <label>Year</label>
              <input
                value={ref.year}
                onChange={(e) => {
                  const next = [...list];
                  next[i] = { ...ref, year: e.target.value };
                  onChange(next);
                }}
              />
            </div>
          </div>
          <button
            type="button"
            className="adm-ghost-btn"
            onClick={() => {
              const next = list.filter((_, j) => j !== i);
              onChange(next.length ? next : undefined);
            }}
          >
            Remove reference
          </button>
        </div>
      ))}
      <button
        type="button"
        className="adm-ghost-btn"
        onClick={() => onChange([...list, { source: "", title: "", year: "" }])}
      >
        Add reference
      </button>
    </div>
  );
}