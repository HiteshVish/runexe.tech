import "server-only";
import {
  getBlogDb,
  queryAllPosts,
  queryPostBySlug,
  queryPublishedPostBySlug,
  queryPublishedPosts,
} from "@/lib/blog/db";
import type { BlogPost } from "@/lib/blog/types";

export {
  BLOG_CATEGORIES,
  formatPostDate,
  type Block,
  type BlogCategory,
  type BlogPost,
  type Reference,
  type Section,
} from "@/lib/blog/types";

/** Published posts, newest first. Drafts never reach the public site through these helpers. */
export async function getPosts(): Promise<BlogPost[]> {
  const db = await getBlogDb();
  return queryPublishedPosts(db);
}

export async function getPost(slug: string): Promise<BlogPost | undefined> {
  const db = await getBlogDb();
  return queryPublishedPostBySlug(db, slug);
}

export async function getFeaturedPost(): Promise<BlogPost | undefined> {
  const posts = await getPosts();
  return posts.find((p) => p.featured) ?? posts[0];
}

/** Same category first, then most popular. */
export async function relatedPosts(post: BlogPost, count = 3): Promise<BlogPost[]> {
  const posts = await getPosts();
  return posts
    .filter((p) => p.slug !== post.slug)
    .sort(
      (a, b) =>
        Number(b.category === post.category) - Number(a.category === post.category) ||
        b.popularity - a.popularity,
    )
    .slice(0, count);
}

/** Every post including drafts. Use only inside /admin. */
export async function getAllPostsAdmin(): Promise<BlogPost[]> {
  const db = await getBlogDb();
  return queryAllPosts(db);
}

/** Any post including drafts. Use only inside /admin. */
export async function getPostAdmin(slug: string): Promise<BlogPost | undefined> {
  const db = await getBlogDb();
  return queryPostBySlug(db, slug);
}
