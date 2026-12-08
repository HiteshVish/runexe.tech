"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PublishButton from "@/components/admin/PublishButton";
import ArticleView from "@/components/blog/ArticleView";
import CtaBand from "@/components/blog/CtaBand";
import PostCard from "@/components/blog/PostCard";
import { ArrowIcon } from "@/components/blog/icons";
import SiteChrome from "@/components/site/SiteChrome";
import SiteFooter from "@/components/site/SiteFooter";
import PageMotion from "@/components/site/PageMotion";
import { readDraftCoverHandoff, readDraftHandoff } from "@/lib/blog/draft-handoff";
import type { BlogPost } from "@/lib/blog/types";
import { SITE_URL } from "@/lib/seo/site";

type Props = { slug: string; related?: BlogPost[] };

/** Renders a draft from this browser when the server instance does not have the row. */
export default function PreviewClientFallback({ slug, related = [] }: Props) {
  const [post, setPost] = useState<BlogPost | null | undefined>(undefined);

  useEffect(() => {
    const stored = readDraftHandoff(slug);
    if (!stored) {
      setPost(null);
      return;
    }
    const cover = readDraftCoverHandoff(slug);
    setPost(cover ? { ...stored, cover } : stored);
  }, [slug]);

  if (post === undefined) {
    return <p className="adm-hint">Loading preview…</p>;
  }

  if (!post) {
    return (
      <div className="adm-preview-shell">
        <div className="adm-err" role="alert" style={{ margin: 24 }}>
          <p style={{ margin: 0 }}>
            This preview is not in this browser yet. Refresh the editor tab once, then open Preview again. If that tab was closed, generate the draft once more.
          </p>
          <Link href="/admin" className="adm-btn adm-btn--primary" style={{ marginTop: 12 }}>
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  const isLive = post.status !== "draft";
  const url = `${SITE_URL}/blog/${post.slug}`;

  return (
    <div className="adm-preview-shell">
      <div className="adm-previewbar" role="region" aria-label="Draft preview controls">
        <div className="adm-previewbar-inner">
          <p>
            <span className={isLive ? "adm-pill adm-pill--live" : "adm-pill adm-pill--draft"}>
              {isLive ? "Live" : "Draft"}
            </span>{" "}
            {isLive
              ? "Currently live on the blog. This is how visitors see it."
              : "Preview only — not public until you publish."}
          </p>
          <div className="adm-actions">
            <Link href="/admin" className="adm-btn adm-btn--sm adm-btn--quiet">
              All posts
            </Link>
            <Link href={`/admin/posts/${slug}/edit`} className="adm-btn adm-btn--sm adm-btn--quiet">
              Edit
            </Link>
            <PublishButton
              slug={slug}
              title={post.title}
              isLive={isLive}
              className={isLive ? "adm-btn adm-btn--sm adm-btn--quiet" : "adm-btn adm-btn--sm adm-btn--primary"}
              redirectTo={isLive ? "/admin" : undefined}
            />
          </div>
        </div>
      </div>

      <SiteChrome />
      <div className="adm-preview-body">
        <div className="bl-page tool-page" id="article-root">
          <ArticleView post={post} url={url} />
          {related.length > 0 ? (
            <section className="ba-related" aria-labelledby="related-title">
              <div className="bl-wrap">
                <div className="ba-related-head">
                  <div>
                    <span className="bl-kicker">Keep reading</span>
                    <h2 id="related-title">Related Insights</h2>
                  </div>
                  <Link href="/blog">
                    View all insights <ArrowIcon />
                  </Link>
                </div>
                <div className="bl-grid">
                  {related.map((item) => (
                    <PostCard key={item.slug} post={item} compact />
                  ))}
                </div>
              </div>
            </section>
          ) : null}
          <div className="bl-wrap">
            <CtaBand />
          </div>
          <PageMotion rootId="article-root" />
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
