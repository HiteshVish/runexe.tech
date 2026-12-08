"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import PublishButton from "@/components/admin/PublishButton";
import { draftWithLocalCover, forgetDraftHandoff, listDraftHandoffs } from "@/lib/blog/draft-handoff";
import { formatPostDate, type BlogPost } from "@/lib/blog/types";

type Filter = "all" | "live" | "draft" | "review";

function needsReview(p: BlogPost): boolean {
  return (
    p.status === "draft" &&
    (p.qualityStatus === "warning" ||
      p.researchStatus === "partial" ||
      p.researchStatus === "unavailable" ||
      Boolean(p.generationWarnings?.length))
  );
}

export default function PostsTable({ posts }: { posts: BlogPost[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [localDrafts, setLocalDrafts] = useState<BlogPost[]>([]);
  const synced = useRef(new Set<string>());

  useEffect(() => {
    const known = new Set(posts.map((post) => post.slug));
    const local = listDraftHandoffs().filter((post) => !known.has(post.slug));
    setLocalDrafts(local);
    for (const post of local) {
      if (synced.current.has(post.slug)) continue;
      synced.current.add(post.slug);
      const body = draftWithLocalCover(post);
      void fetch("/api/admin/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
        .then((res) => {
          if (res.ok) router.refresh();
          else if (res.status !== 409) synced.current.delete(post.slug);
        })
        .catch(() => {
          synced.current.delete(post.slug);
        });
    }
  }, [posts, router]);

  const visible = useMemo(() => [...localDrafts, ...posts], [localDrafts, posts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visible.filter((p) => {
      if (filter === "live" && p.status === "draft") return false;
      if (filter === "draft" && p.status !== "draft") return false;
      if (filter === "review" && !needsReview(p)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [visible, filter, query]);

  async function remove(slug: string, title: string) {
    if (!window.confirm(`Delete “${title}”? This cannot be undone.`)) return;
    setBusy(slug);
    try {
      const res = await fetch(`/api/admin/posts/${encodeURIComponent(slug)}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(data.error ?? "Delete failed");
        return;
      }
      forgetDraftHandoff(slug);
      setLocalDrafts((current) => current.filter((post) => post.slug !== slug));
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  const counts = {
    all: visible.length,
    live: visible.filter((p) => p.status !== "draft").length,
    draft: visible.filter((p) => p.status === "draft").length,
    review: visible.filter(needsReview).length,
  };

  if (visible.length === 0) {
    return (
      <div className="adm-card adm-empty">
        <p className="adm-empty-title">No posts yet</p>
        <p className="adm-hint">Generate one with AI above, or create a post manually.</p>
        <Link href="/admin/posts/new" className="adm-btn adm-btn--quiet">
          New post
        </Link>
      </div>
    );
  }

  return (
    <div className="adm-posts">
      <div className="adm-posts-toolbar">
        <div className="adm-tabs" role="tablist" aria-label="Filter posts">
          {(
            [
              ["all", "All"],
              ["live", "Live"],
              ["draft", "Drafts"],
              ["review", "Needs review"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              className={filter === id ? "is-active" : undefined}
              onClick={() => setFilter(id)}
            >
              {label}
              <span>{counts[id]}</span>
            </button>
          ))}
        </div>
        <div className="adm-field adm-field--search">
          <label htmlFor="adm-post-search" className="adm-sr">
            Search posts
          </label>
          <input
            id="adm-post-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, slug, category…"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="adm-card adm-empty">
          <p className="adm-empty-title">No matches</p>
          <p className="adm-hint">Try another filter or clear the search.</p>
          <button type="button" className="adm-btn adm-btn--quiet" onClick={() => { setFilter("all"); setQuery(""); }}>
            Reset filters
          </button>
        </div>
      ) : (
        <div className="adm-card adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Post</th>
                <th>Status</th>
                <th>Category</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const isLive = p.status !== "draft";
                const review = needsReview(p);
                return (
                  <tr key={p.slug}>
                    <td>
                      <div className="adm-post-cell">
                        <strong>{p.title}</strong>
                        <span className="adm-slug">/{p.slug}</span>
                        {p.aiGenerated ? <span className="adm-meta-chip">AI draft</span> : null}
                        {p.researchStatus ? (
                          <span className="adm-meta-chip">Research: {p.researchStatus}</span>
                        ) : null}
                        {p.qualityStatus === "warning" ? (
                          <span className="adm-meta-chip adm-meta-chip--warn">Needs fact review</span>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <div className="adm-status-stack">
                        <span className={isLive ? "adm-pill adm-pill--live" : "adm-pill adm-pill--draft"}>
                          {isLive ? "Live" : "Draft"}
                        </span>
                        {p.featured ? <span className="adm-pill">Featured</span> : null}
                        {review ? <span className="adm-pill adm-pill--draft">Review</span> : null}
                      </div>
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
                          {isLive ? "Open" : "Preview"}
                        </Link>
                        <Link href={`/admin/posts/${p.slug}/edit`} className="adm-btn adm-btn--sm adm-btn--quiet">
                          Edit
                        </Link>
                        <PublishButton
                          slug={p.slug}
                          title={p.title}
                          isLive={isLive}
                          className={
                            isLive
                              ? "adm-btn adm-btn--sm adm-btn--quiet"
                              : "adm-btn adm-btn--sm adm-btn--primary"
                          }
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
      )}
    </div>
  );
}
