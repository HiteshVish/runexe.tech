import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/blog/admin-guard";
import { queryPostBySlug, setFeaturedPost, setPostStatus, upsertPost, withBlogMutation } from "@/lib/blog/db";
import { revalidateBlogPaths } from "@/lib/blog/revalidate-blog";
import { storageErrorMessage } from "@/lib/blog/storage-error";
import { parseBlogPost } from "@/lib/blog/validate";

type Ctx = { params: Promise<{ slug: string }> };

/** Publishes a draft (`{ "published": true }`) or takes a live post back to draft (`{ "published": false }`). */
export async function POST(request: Request, context: Ctx) {
  const gate = await requireAdmin(request);
  if (!gate.ok) return gate.response;
  const { slug } = await context.params;

  let body: { published?: unknown; post?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (typeof body.published !== "boolean") {
    return NextResponse.json({ error: "published must be true or false" }, { status: 400 });
  }
  const published = body.published;
  const status = published ? "published" : "draft";

  let found = false;
  try {
    found = await withBlogMutation((database) => {
      let post = queryPostBySlug(database, slug);
      if (!post && body.post) {
        const parsed = parseBlogPost(body.post);
        if (!parsed.ok || parsed.post.slug !== slug) return false;
        post = { ...parsed.post, status };
        upsertPost(database, post);
      }
      if (!post) return false;
      setPostStatus(database, slug, status);
      // A draft marked as featured takes over the featured slot only once it is live.
      if (published && post.featured) setFeaturedPost(database, slug);
      return true;
    });
  } catch (err) {
    const message = storageErrorMessage(err);
    if (message) return NextResponse.json({ error: message }, { status: 503 });
    throw err;
  }
  if (!found) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  revalidateBlogPaths();
  return NextResponse.json({ ok: true, status: published ? "published" : "draft" });
}
