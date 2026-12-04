import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/blog/admin-guard";
import { designCover } from "@/lib/blog/ai/art-director";
import { buildBlogImagePrompt } from "@/lib/blog/ai/blog-image-prompt";
import { generateCover } from "@/lib/blog/ai/cover";
import { AiError, aiConfigError } from "@/lib/blog/ai/provider";
import { getBlogDb, queryPostBySlug } from "@/lib/blog/db";
import { saveCover } from "@/lib/blog/media";
import { StorageError, storageErrorMessage } from "@/lib/blog/storage-error";

export const maxDuration = 120;

type Ctx = { params: Promise<{ slug: string }> };

type CoverBody = {
  prompt?: unknown;
  title?: unknown;
  excerpt?: unknown;
  coverConcept?: unknown;
  imagePrompt?: unknown;
};

/**
 * Generates a new cover image for a post and returns its URL + metadata.
 * Custom prompt is preserved as the primary creative instruction.
 * The post itself is not changed until the editor saves.
 *
 * On Vercel, the draft may exist only in the browser handoff — accept title/excerpt
 * from the request body when the DB row is not on this instance yet.
 */
export async function POST(request: Request, context: Ctx) {
  const gate = await requireAdmin(request);
  if (!gate.ok) return gate.response;
  const { slug } = await context.params;

  let body: CoverBody = {};
  try {
    body = (await request.json()) as CoverBody;
  } catch {
    // No body: derive from post.
  }

  const configError = aiConfigError();
  if (configError) {
    return NextResponse.json({ error: configError }, { status: 503 });
  }

  let post;
  try {
    post = queryPostBySlug(await getBlogDb(), slug);
  } catch (err) {
    const message = storageErrorMessage(err);
    if (message) return NextResponse.json({ error: message }, { status: 503 });
    throw err;
  }
  const title =
    (typeof body.title === "string" && body.title.trim()) || post?.title || "";
  const excerpt =
    (typeof body.excerpt === "string" && body.excerpt.trim()) || post?.excerpt || "";
  const coverConcept =
    (typeof body.coverConcept === "string" && body.coverConcept.trim()) || post?.coverConcept || undefined;
  const imagePrompt =
    (typeof body.imagePrompt === "string" && body.imagePrompt.trim()) || post?.imagePrompt || undefined;

  if (!title) {
    return NextResponse.json(
      { error: "Post not found on this server yet. Save the draft once, then regenerate the cover." },
      { status: 404 },
    );
  }

  const custom = typeof body.prompt === "string" ? body.prompt.trim() : "";

  try {
    const art = await designCover({
      title,
      excerpt,
      coverConcept,
      imagePrompt,
      customPrompt: custom || undefined,
    });
    const headings = post?.sections.map((section) => section.title) ?? [];
    const scene = buildBlogImagePrompt({
      title,
      category: post?.category,
      excerpt,
      headings,
      keywords: [post?.primaryKeyword, coverConcept || art.art.concept].filter((item): item is string => Boolean(item)),
      customPrompt: custom || undefined,
    });
    const image = await generateCover(scene);
    const cover = await saveCover(slug, image.bytes, image.ext);
    return NextResponse.json({
      cover,
      coverAlt: art.art.altText,
      coverConcept: art.art.concept,
      imagePrompt: scene.slice(0, 500),
      coverMeta: {
        width: image.width,
        height: image.height,
        sourceWidth: image.sourceWidth,
        sourceHeight: image.sourceHeight,
        model: image.model,
        steps: image.steps,
        prompt: scene.slice(0, 500),
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    if (!(err instanceof AiError) && !(err instanceof StorageError)) console.error("[blog-ai]", err);
    if (err instanceof StorageError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof AiError ? err.message : "The cover image could not be generated. Try again.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
