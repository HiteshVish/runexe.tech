import { NextResponse } from "next/server";
import { queryPostBySlug, setFeaturedPost, setPostStatus, withBlogMutation } from "@/lib/blog/db";
import { revalidateBlogPaths } from "@/lib/blog/revalidate-blog";

type Ctx = { params: Promise<{ slug: string }> };

/** Publishes a draft (`{ "published": true }`) or takes a live post back to draft (`{ "published": false }`). */
export async function POST(request: Request, context: Ctx) {
  const { slug } = await context.params;

  let body: { published?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (typeof body.published !== "boolean") {
    return NextResponse.json({ error: "published must be true or false" }, { status: 400 });
  }
  const published = body.published;

  const found = await withBlogMutation((database) => {
    const post = queryPostBySlug(database, slug);
    if (!post) return false;
    setPostStatus(database, slug, published ? "published" : "draft");
    // A draft marked as featured takes over the featured slot only once it is live.
    if (published && post.featured) setFeaturedPost(database, slug);
    return true;
  });
  if (!found) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  revalidateBlogPaths();
  return NextResponse.json({ ok: true, status: published ? "published" : "draft" });
}
