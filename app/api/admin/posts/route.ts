import { NextResponse } from "next/server";
import { getBlogDb, queryAllPosts, queryPostBySlug, setFeaturedPost, upsertPost, withBlogMutation } from "@/lib/blog/db";
import { revalidateBlogPaths } from "@/lib/blog/revalidate-blog";
import { parseBlogPost } from "@/lib/blog/validate";

export async function GET() {
  const db = await getBlogDb();
  return NextResponse.json({ posts: queryAllPosts(db) });
}

export async function POST(request: Request) {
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

  revalidateBlogPaths();
  return NextResponse.json({ post: parsed.post }, { status: 201 });
}
