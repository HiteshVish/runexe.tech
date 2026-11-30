"use client";

import { useMemo, useState, type ReactNode } from "react";
import { BLOG_CATEGORIES, type BlogPost } from "@/lib/blog/types";
import PostCard from "./PostCard";
import { SearchIcon } from "./icons";

const PAGE_SIZE = 6;
type Sort = "latest" | "popular";

export default function BlogExplorer({
  posts,
  featuredSlug,
  intro,
  featured,
}: {
  posts: BlogPost[];
  featuredSlug: string;
  intro: ReactNode;
  featured: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("latest");
  const [showAll, setShowAll] = useState(false);

  const q = query.trim().toLowerCase();
  const filtering = q !== "" || category !== "all";

  const results = useMemo(() => {
    const list = posts.filter((p) => {
      // The featured post already has its own card above, so it only joins the grid when searching or filtering.
      if (!filtering && p.slug === featuredSlug) return false;
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return `${p.title} ${p.excerpt} ${p.category}`.toLowerCase().includes(q);
    });
    return list.sort((a, b) => (sort === "popular" ? b.popularity - a.popularity : b.date.localeCompare(a.date)));
  }, [posts, featuredSlug, filtering, category, q, sort]);

  const visible = showAll || filtering ? results : results.slice(0, PAGE_SIZE);
  const hasMore = visible.length < results.length;

  const reset = () => {
    setQuery("");
    setCategory("all");
  };

  return (
    <>
      <section className="bl-hero">
        <div className="bl-wrap">
          <div className="bl-hero-copy">
            {intro}
            <div className="bl-search" role="search">
              <SearchIcon />
              <label htmlFor="blog-search" className="sr-only">
                Search articles
              </label>
              <input
                id="blog-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search articles, technologies and business insights..."
                autoComplete="off"
              />
            </div>
          </div>
        </div>
      </section>

      {!filtering && <div className="bl-wrap">{featured}</div>}

      <section className="bl-wrap" aria-label="All articles">
        <div className="bl-toolbar">
          <div className="bl-tabs" role="group" aria-label="Filter by category">
            {["all", ...BLOG_CATEGORIES].map((c) => (
              <button
                key={c}
                type="button"
                className="bl-tab"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c === "all" ? "All Insights" : c}
              </button>
            ))}
          </div>
          <div className="bl-sort" role="group" aria-label="Sort articles">
            <button type="button" aria-pressed={sort === "latest"} onClick={() => setSort("latest")}>
              Latest
            </button>
            <button type="button" aria-pressed={sort === "popular"} onClick={() => setSort("popular")}>
              Most Popular
            </button>
          </div>
        </div>

        <div className="bl-grid" aria-live="polite">
          {visible.map((p) => (
            <PostCard key={p.slug} post={p} />
          ))}
          {results.length === 0 && (
            <p className="bl-empty">
              No articles match that yet.{" "}
              <button type="button" onClick={reset}>
                Clear filters
              </button>
            </p>
          )}
        </div>

        {(hasMore || (!filtering && showAll && results.length > PAGE_SIZE)) && (
          <div className="bl-more">
            <button
              type="button"
              className="bl-btn bl-btn--quiet"
              onClick={() => setShowAll((s) => !s)}
            >
              {hasMore ? "Load More Articles" : "Show Fewer"}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
