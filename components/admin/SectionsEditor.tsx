"use client";

import BlockEditor from "@/components/admin/BlockEditor";
import { slugifyTitle } from "@/lib/blog/validate";
import type { Block, Section } from "@/lib/blog/types";

type Props = {
  sections: Section[];
  onChange: (sections: Section[]) => void;
};

export default function SectionsEditor({ sections, onChange }: Props) {
  function updateSection(index: number, section: Section) {
    const next = [...sections];
    next[index] = section;
    onChange(next);
  }

  return (
  <div>
    <h2 className="adm-section-title">Sections</h2>
    {sections.map((section, si) => (
      <div key={si} className="adm-card adm-card--nested">
        <div className="adm-panel-head">
          <h3>Section {si + 1}</h3>
          <button
            type="button"
            className="adm-ghost-btn"
            onClick={() => onChange(sections.filter((_, i) => i !== si))}
            disabled={sections.length <= 1}
          >
            Remove section
          </button>
        </div>
        <div className="adm-row adm-row--2">
          <div className="adm-field">
            <label>Title</label>
            <input
              value={section.title}
              onChange={(e) => {
                const title = e.target.value;
                const id = section.id || slugifyTitle(title);
                updateSection(si, { ...section, title, id: section.id ? section.id : id });
              }}
            />
          </div>
          <div className="adm-field">
            <label>Section ID (URL anchor)</label>
            <input
              value={section.id}
              onChange={(e) => updateSection(si, { ...section, id: slugifyTitle(e.target.value) || section.id })}
            />
          </div>
        </div>
        {section.blocks.map((block, bi) => (
          <BlockEditor
            key={bi}
            index={bi}
            block={block}
            onChange={(b) => {
              const blocks = [...section.blocks];
              blocks[bi] = b;
              updateSection(si, { ...section, blocks });
            }}
            onRemove={() => {
              const blocks = section.blocks.filter((_, i) => i !== bi);
              if (blocks.length === 0) blocks.push({ type: "p", text: "" } as Block);
              updateSection(si, { ...section, blocks });
            }}
          />
        ))}
        <button
          type="button"
          className="adm-ghost-btn"
          onClick={() => updateSection(si, { ...section, blocks: [...section.blocks, { type: "p", text: "" }] })}
        >
          Add block
        </button>
      </div>
    ))}
    <button
      type="button"
      className="adm-btn adm-btn--quiet"
      onClick={() =>
        onChange([
          ...sections,
          {
            id: `section-${sections.length + 1}`,
            title: "New section",
            blocks: [{ type: "p", text: "" }],
          },
        ])
      }
    >
      Add section
    </button>
  </div>
  );
}