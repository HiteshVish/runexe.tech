"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { draftWithLocalCover, readDraftHandoff, saveDraftHandoff } from "@/lib/blog/draft-handoff";

type Props = {
  slug: string;
  title: string;
  /** Current state of the post: live posts get "Unpublish", drafts get "Publish". */
  isLive: boolean;
  className?: string;
  /** Where to go after the change. Stays on the page and refreshes it when omitted. */
  redirectTo?: string;
};

/** Publishes a draft or takes a live post offline. Used in the posts table and the draft preview. */
export default function PublishButton({ slug, title, isLive, className, redirectTo }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const question = isLive
      ? `Unpublish “${title}”? It will disappear from the public blog and become a draft.`
      : `Publish “${title}” to the public blog now?`;
    if (!window.confirm(question)) return;

    setBusy(true);
    try {
      const current = readDraftHandoff(slug);
      const post = current ? draftWithLocalCover(current) : undefined;
      const res = await fetch(`/api/admin/posts/${encodeURIComponent(slug)}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !isLive, post }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(data.error ?? "The change could not be saved.");
        return;
      }
      if (post) saveDraftHandoff({ ...post, status: !isLive ? "published" : "draft" });
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch {
      window.alert("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className={className} disabled={busy} onClick={() => void toggle()}>
      {busy ? "…" : isLive ? "Unpublish" : "Publish"}
    </button>
  );
}
