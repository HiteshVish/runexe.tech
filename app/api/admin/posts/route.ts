import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/blog/admin-guard";
import { getBlogDb, queryAllPosts, queryPostBySlug, setFeaturedPost, upsertPost, withBlogMutation } from "@/lib/blog/db";
import { revalidateBlogPaths } from "@/lib/blog/revalidate-blog";
import { storageErrorMessage } from "@/lib/blog/storage-error";
import { parseBlogPost } from "@/lib/blog/validate";

export async function GET(request: Request) {
  const gate = await requireAdmin(request);
  if (!gate.ok) return gate.response;
  try {
    const db = await getBlogDb();
    return NextResponse.json({ posts: queryAllPosts(db) });
  } catch (err) {
    const message = storageErrorMessage(err);
    if (message) return NextResponse.json({ error: message }, { status: 503 });
    throw err;
  }
}

export async function POST(request: Request) {
  const gate = await requireAdmin(request);
  if (!gate.ok) return gate.response;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parseBlogPost(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Validation failed", errors: parsed.errors }, { status: 400 });
  }

  try {
    const db = await getBlogDb();
    if (queryPostBySlug(db, parsed.post.slug)) {
      return NextResponse.json({ error: "A post with this slug already exists" }, { status: 409 });
    }
    await withBlogMutation((database) => {
      upsertPost(database, parsed.post);
      // A featured draft only takes over the featured slot when it is published.
      if (parsed.post.featured && parsed.post.status === "published") {
        setFeaturedPost(database, parsed.post.slug);
      }
    });
  } catch (err) {
    const message = storageErrorMessage(err);
    if (message) return NextResponse.json({ error: message }, { status: 503 });
    throw err;
  }

  revalidateBlogPaths();
  return NextResponse.json({ post: parsed.post }, { status: 201 });
}
