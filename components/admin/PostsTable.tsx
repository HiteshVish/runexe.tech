"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import PublishButton from "@/components/admin/PublishButton";
import { formatPostDate, type BlogPost } from "@/lib/blog/types";

export default function PostsTable({ posts }: { posts: BlogPost[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function remove(slug: string, title: string) {
    if (!window.confirm(`Delete “${title}”? This cannot be undone.`)) return;
    setBusy(slug);
    try {
      const res = await fetch(`/api/admin/posts/${encodeURIComponent(slug)}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(data.error ?? "Delete failed");
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  if (posts.length === 0) {
    return (
      <div className="adm-card adm-empty">
        <p className="adm-empty-title">No posts yet</p>
        <p className="adm-hint">Generate one with AI above, or create a new post manually.</p>
        <Link href="/admin/posts/new" className="adm-btn adm-btn--quiet">
          New post
        </Link>
      </div>
    );
  }

  return (
    <div className="adm-card adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Status</th>
            <th>Category</th>
            <th>Date</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {posts.map((p) => {
            const isLive = p.status !== "draft";
            return (
              <tr key={p.slug}>
                <td>
                  <strong>{p.title}</strong>
                  <br />
                  <span className="adm-slug">{p.slug}</span>
                </td>
                <td>
                  <span className={isLive ? "adm-pill adm-pill--live" : "adm-pill adm-pill--draft"}>
                    {isLive ? "Live" : "Draft"}
                  </span>
                  {p.featured ? (
                    <>
                      {" "}
                      <span className="adm-pill">Featured</span>
                    </>
                  ) : null}
                </td>
                <td>{p.category}</td>
                <td>
                  <time dateTime={p.date}>{formatPostDate(p.date)}</time>
                </td>
                <td>
                  <div className="adm-actions">
                    <Link
                      href={isLive ? `/blog/${p.slug}` : `/admin/posts/${p.slug}/preview`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="adm-btn adm-btn--sm adm-btn--view"
                    >
                      View
                    </Link>
                    <Link href={`/admin/posts/${p.slug}/edit`} className="adm-btn adm-btn--sm adm-btn--quiet">
                      Edit
                    </Link>
                    <PublishButton
                      slug={p.slug}
                      title={p.title}
                      isLive={isLive}
                      className="adm-btn adm-btn--sm adm-btn--quiet"
                    />
                    <button
                      type="button"
                      className="adm-btn adm-btn--sm adm-btn--danger"
                      disabled={busy === p.slug}
                      onClick={() => void remove(p.slug, p.title)}
                    >
                      {busy === p.slug ? "…" : "Delete"}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
