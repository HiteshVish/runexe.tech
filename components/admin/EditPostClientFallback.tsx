"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PostForm from "@/components/admin/PostForm";
import { draftHandoffKey } from "@/lib/blog/draft-handoff";
import type { BlogPost } from "@/lib/blog/types";

type Props = {
  slug: string;
  generated?: string;
};

/** Opens a draft from sessionStorage when the serverless DB instance hasn't synced yet. */
export default function EditPostClientFallback({ slug, generated }: Props) {
  const [post, setPost] = useState<BlogPost | null | undefined>(undefined);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftHandoffKey(slug));
      if (!raw) {
        setPost(null);
        return;
      }
      setPost(JSON.parse(raw) as BlogPost);
    } catch {
      setPost(null);
    }
  }, [slug]);

  if (post === undefined) {
    return <p className="adm-hint">Loading draft…</p>;
  }

  if (!post) {
    return (
      <div className="adm-err" role="alert">
        <p style={{ margin: 0 }}>
          This draft is not available on this server instance yet. Go back to the dashboard — if generation
          finished, the post should appear after a refresh.
        </p>
        <Link href="/admin" className="adm-btn adm-btn--primary" style={{ marginTop: 12 }}>
          Back to dashboard
        </Link>
      </div>
    );
  }

  const isDraft = post.status === "draft";

  return (
    <>
      <div className="adm-head">
        <div>
          <h1 className="adm-title">
            Edit post{" "}
            <span className={isDraft ? "adm-pill adm-pill--draft" : "adm-pill adm-pill--live"}>
              {isDraft ? "Draft" : "Live"}
            </span>
          </h1>
          <p className="adm-lead">{post.title}</p>
        </div>
        <Link
          href={isDraft ? `/admin/posts/${slug}/preview` : `/blog/${slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="adm-btn adm-btn--primary"
        >
          View
        </Link>
      </div>

      {generated ? (
        <div className="adm-note" role="status">
          <strong>AI draft created.</strong> It is not public yet. Read it through, check every fact, edit anything you
          like, then choose “Save and publish”.
          {generated === "no-cover" || generated === "warning" ? (
            <> Review the generation warnings below before publishing.</>
          ) : null}
        </div>
      ) : null}

      {post.generationWarnings?.length ? (
        <div className="adm-err" role="status">
          <strong>Generation warnings</strong>
          <ul>
            {post.generationWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <PostForm initial={post} mode="edit" originalSlug={slug} />
    </>
  );
}
