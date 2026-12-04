import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/blog/admin-guard";
import {
  deletePost,
  getBlogDb,
  queryPostBySlug,
  setFeaturedPost,
  upsertPost,
  withBlogMutation,
} from "@/lib/blog/db";
import { deleteCoverFile } from "@/lib/blog/media";
import { revalidateBlogPaths } from "@/lib/blog/revalidate-blog";
import { storageErrorMessage } from "@/lib/blog/storage-error";
import { parseBlogPost } from "@/lib/blog/validate";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: Ctx) {
  const gate = await requireAdmin(request);
  if (!gate.ok) return gate.response;
  const { slug } = await context.params;
  try {
    const db = await getBlogDb();
    const post = queryPostBySlug(db, slug);
    if (!post) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ post });
  } catch (err) {
    const message = storageErrorMessage(err);
    if (message) return NextResponse.json({ error: message }, { status: 503 });
    throw err;
  }
}

export async function PUT(request: Request, context: Ctx) {
  const gate = await requireAdmin(request);
  if (!gate.ok) return gate.response;
  const { slug: urlSlug } = await context.params;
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

  let existing;
  try {
    const db = await getBlogDb();
    existing = queryPostBySlug(db, urlSlug);
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (parsed.post.slug !== urlSlug && queryPostBySlug(db, parsed.post.slug)) {
      return NextResponse.json({ error: "A post with this slug already exists" }, { status: 409 });
    }
    await withBlogMutation((database) => {
      if (parsed.post.slug !== urlSlug) {
        deletePost(database, urlSlug);
      }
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

  // The previous generated cover is no longer referenced once a new one is saved.
  if (existing && existing.cover !== parsed.post.cover) await deleteCoverFile(existing.cover);

  revalidateBlogPaths();
  return NextResponse.json({ post: parsed.post });
}

export async function DELETE(request: Request, context: Ctx) {
  const gate = await requireAdmin(request);
  if (!gate.ok) return gate.response;
  const { slug } = await context.params;

  let deleted: Awaited<ReturnType<typeof queryPostBySlug>> | null;
  try {
    deleted = await withBlogMutation((database) => {
      const post = queryPostBySlug(database, slug);
      if (!post) return null;
      deletePost(database, slug);
      return post;
    });
  } catch (err) {
    const message = storageErrorMessage(err);
    if (message) return NextResponse.json({ error: message }, { status: 503 });
    throw err;
  }
  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await deleteCoverFile(deleted.cover);
  revalidateBlogPaths();
  return NextResponse.json({ ok: true });
}
