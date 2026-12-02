"use client";

import { useState } from "react";
import type { CoverMeta } from "@/lib/blog/types";

type CoverUpdate = {
  cover: string;
  coverAlt?: string;
  coverConcept?: string;
  imagePrompt?: string;
  coverMeta?: CoverMeta;
};

type DraftContext = {
  title: string;
  excerpt: string;
  coverConcept?: string;
  imagePrompt?: string;
};

type Props = {
  cover: string;
  /** Slug the post is saved under. Without it (a new, unsaved post) the cover cannot be generated yet. */
  slug?: string;
  /** Used when the serverless DB instance doesn't have the draft yet. */
  draft?: DraftContext;
  onCover: (update: string | CoverUpdate) => void;
};

function hasCoverPreview(cover: string): boolean {
  if (!cover.trim()) return false;
  if (cover.startsWith("data:image/")) return true;
  if (cover.startsWith("http://") || cover.startsWith("https://") || cover.startsWith("/")) {
    return /\.(jpe?g|png|webp|avif|gif)(\?.*)?$/i.test(cover) || cover.includes("/media/");
  }
  return false;
}

/** Cover thumbnail plus "Regenerate cover with AI" for the post editor. */
export default function CoverTools({ cover, slug, draft, onCover }: Props) {
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);

  async function regenerate() {
    if (!slug) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/posts/${encodeURIComponent(slug)}/cover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          title: draft?.title,
          excerpt: draft?.excerpt,
          coverConcept: draft?.coverConcept,
          imagePrompt: draft?.imagePrompt,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as CoverUpdate & { error?: string };
      if (!res.ok || !data.cover) {
        setError(data.error ?? "The cover image could not be generated.");
        return;
      }
      onCover({
        cover: data.cover,
        coverAlt: data.coverAlt,
        coverConcept: data.coverConcept,
        imagePrompt: data.imagePrompt,
        coverMeta: data.coverMeta,
      });
      setChanged(true);
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-cover">
      {hasCoverPreview(cover) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover} alt="Current cover" className="adm-cover-thumb" />
      ) : (
        <div className="adm-cover-thumb adm-cover-thumb--empty">No cover yet</div>
      )}
      <div className="adm-cover-side">
        {slug ? (
          <>
            <div className="adm-field">
              <label htmlFor="cover-prompt">Describe a new cover (optional — kept as primary instruction)</label>
              <input
                id="cover-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Split rail workflow vs decision hub with approval checkpoint"
                disabled={busy}
              />
            </div>
            <button type="button" className="adm-btn adm-btn--quiet" onClick={() => void regenerate()} disabled={busy}>
              {busy ? "Creating cover…" : "Regenerate cover with AI"}
            </button>
            {changed && !error ? <p className="adm-hint">New cover ready. Save the post to keep it.</p> : null}
            {error ? <p className="adm-hint adm-hint--err">{error}</p> : null}
          </>
        ) : (
          <p className="adm-hint">Save the post once to generate a cover with AI.</p>
        )}
      </div>
    </div>
  );
}
