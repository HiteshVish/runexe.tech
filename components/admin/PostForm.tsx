"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveDraftHandoff } from "@/lib/blog/draft-handoff";
import { useState } from "react";
import CoverTools from "@/components/admin/CoverTools";
import PostMetaFields from "@/components/admin/PostMetaFields";
import ReferencesEditor from "@/components/admin/ReferencesEditor";
import SectionsEditor from "@/components/admin/SectionsEditor";
import type { BlogPost, PostStatus } from "@/lib/blog/types";

type Props = {
  initial: BlogPost;
  mode: "create" | "edit";
  originalSlug?: string;
};

export default function PostForm({ initial, mode, originalSlug }: Props) {
  const router = useRouter();
  const [post, setPost] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState<PostStatus | null>(null);

  /** Status the post has in the database right now. New posts start as drafts. */
  const savedStatus: PostStatus = mode === "edit" && initial.status !== "draft" ? "published" : "draft";
  const isLive = savedStatus === "published";

  async function save(status: PostStatus) {
    if (saving) return;
    setErrors([]);
    setSaving(status);
    try {
      const url =
        mode === "create"
          ? "/api/admin/posts"
          : `/api/admin/posts/${encodeURIComponent(originalSlug ?? post.slug)}`;
      const res = await fetch(url, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...post, status }),
      });
      const data = (await res.json().catch(() => ({}))) as { errors?: string[]; error?: string };
      if (!res.ok) {
        setErrors(data.errors ?? [data.error ?? "Save failed"]);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      try {
        saveDraftHandoff({ ...post, status });
      } catch {
        // The server copy is the backup when this browser cannot store the draft.
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setErrors(["Network error"]);
    } finally {
      setSaving(null);
    }
  }

  return (
    // Pressing Enter in a field saves with the current status, so it can never publish by accident.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save(savedStatus);
      }}
    >
      {errors.length > 0 ? (
        <div className="adm-err">
          <strong>Could not save:</strong>
          <ul>
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <PostMetaFields
        post={post}
        onChange={setPost}
        autoSlug={mode === "create"}
        coverTools={
          <CoverTools
            cover={post.cover}
            slug={mode === "edit" ? originalSlug : undefined}
            draft={{
              title: post.title,
              excerpt: post.excerpt,
              coverConcept: post.coverConcept,
              imagePrompt: post.imagePrompt,
            }}
            onCover={(update) =>
              setPost((p) => {
                if (typeof update === "string") return { ...p, cover: update };
                return {
                  ...p,
                  cover: update.cover,
                  ...(update.coverAlt ? { coverAlt: update.coverAlt } : {}),
                  ...(update.coverConcept ? { coverConcept: update.coverConcept } : {}),
                  ...(update.imagePrompt ? { imagePrompt: update.imagePrompt } : {}),
                  ...(update.coverMeta ? { coverMeta: update.coverMeta } : {}),
                };
              })
            }
          />
        }
      />

      <div className="adm-stack" aria-hidden="true" />

      <SectionsEditor sections={post.sections} onChange={(sections) => setPost({ ...post, sections })} />

      <div className="adm-stack" aria-hidden="true" />

      <ReferencesEditor
        references={post.references}
        onChange={(references) => setPost({ ...post, references })}
      />

      <h2 className="adm-section-title" id="form-actions">
        Save
      </h2>
      <div className="adm-toolbar">
        {mode === "edit" && originalSlug ? (
          <Link
            href={isLive ? `/blog/${originalSlug}` : `/admin/posts/${originalSlug}/preview`}
            target="_blank"
            rel="noopener noreferrer"
            className="adm-btn adm-btn--quiet adm-toolbar-view"
          >
            View
          </Link>
        ) : null}
        <Link href="/admin" className="adm-btn adm-btn--quiet adm-toolbar-cancel">
          Cancel
        </Link>
        <span className="adm-toolbar-spacer" aria-hidden="true" />
        {isLive ? (
          <>
            <button type="button" className="adm-btn adm-btn--quiet" disabled={saving !== null} onClick={() => void save("draft")}>
              {saving === "draft" ? "Saving…" : "Save and move to draft"}
            </button>
            <button type="button" className="adm-btn adm-btn--primary" disabled={saving !== null} onClick={() => void save("published")}>
              {saving === "published" ? "Saving…" : "Save changes"}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="adm-btn adm-btn--quiet" disabled={saving !== null} onClick={() => void save("draft")}>
              {saving === "draft" ? "Saving…" : "Save draft"}
            </button>
            <button type="button" className="adm-btn adm-btn--primary" disabled={saving !== null} onClick={() => void save("published")}>
              {saving === "published" ? "Publishing…" : "Save and publish"}
            </button>
          </>
        )}
      </div>
      {mode === "edit" ? (
        <p className="adm-hint adm-toolbar-hint">View shows the last saved version. Save draft or publish to include recent edits.</p>
      ) : (
        <p className="adm-hint adm-toolbar-hint">Save a draft first to open View and see how the post will look on the site.</p>
      )}
    </form>
  );
}
