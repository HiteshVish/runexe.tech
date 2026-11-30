"use client";

import { BLOG_CATEGORIES, type BlogPost } from "@/lib/blog/types";
import { slugifyTitle } from "@/lib/blog/validate";

type Props = {
  post: BlogPost;
  onChange: (post: BlogPost) => void;
  slugLocked?: boolean;
  autoSlug?: boolean;
  /** Rendered under the cover fields (thumbnail, AI regenerate). */
  coverTools?: React.ReactNode;
};

export default function PostMetaFields({ post, onChange, slugLocked, autoSlug, coverTools }: Props) {
  function set<K extends keyof BlogPost>(key: K, value: BlogPost[K]) {
    onChange({ ...post, [key]: value });
  }

  return (
    <div className="adm-card">
      <h2 className="adm-section-title">Metadata</h2>
      <div className="adm-field">
        <label>Title</label>
        <input
          value={post.title}
          onChange={(e) => {
            const title = e.target.value;
            const next = { ...post, title };
            if (autoSlug) next.slug = slugifyTitle(title);
            onChange(next);
          }}
        />
      </div>
      <div className="adm-row adm-row--2">
        <div className="adm-field">
          <label>Slug</label>
          <input
            value={post.slug}
            readOnly={slugLocked}
            onChange={(e) => set("slug", slugifyTitle(e.target.value))}
          />
        </div>
        <div className="adm-field">
          <label>Category</label>
          <select value={post.category} onChange={(e) => set("category", e.target.value as BlogPost["category"])}>
            {BLOG_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="adm-field">
        <label>Excerpt</label>
        <textarea value={post.excerpt} onChange={(e) => set("excerpt", e.target.value)} rows={3} />
      </div>
      <div className="adm-row adm-row--3">
        <div className="adm-field">
          <label>Date</label>
          <input type="date" value={post.date} onChange={(e) => set("date", e.target.value)} />
        </div>
        <div className="adm-field">
          <label>Read minutes</label>
          <input
            type="number"
            min={1}
            value={post.readMinutes}
            onChange={(e) => set("readMinutes", Number(e.target.value))}
          />
        </div>
        <div className="adm-field">
          <label>Popularity score</label>
          <input
            type="number"
            value={post.popularity}
            onChange={(e) => set("popularity", Number(e.target.value))}
          />
        </div>
      </div>
      <div className="adm-row adm-row--2">
        <div className="adm-field">
          <label>Cover image URL</label>
          <input value={post.cover} onChange={(e) => set("cover", e.target.value)} placeholder="/assets/blog/…" />
        </div>
        <div className="adm-field">
          <label>Cover alt text</label>
          <input value={post.coverAlt} onChange={(e) => set("coverAlt", e.target.value)} />
        </div>
      </div>
      {coverTools}
      <div className="adm-field">
        <label>Author</label>
        <input value={post.author} onChange={(e) => set("author", e.target.value)} />
      </div>
      <div className="adm-field">
        <label>Intro</label>
        <textarea value={post.intro} onChange={(e) => set("intro", e.target.value)} rows={4} />
      </div>
      <label className="adm-check">
        <input
          type="checkbox"
          checked={Boolean(post.featured)}
          onChange={(e) => set("featured", e.target.checked ? true : undefined)}
        />
        Featured article (only one should be featured)
      </label>
    </div>
  );
}