import { NextResponse } from "next/server";
import { designCover } from "@/lib/blog/ai/art-director";
import { buildRegenPrompt, generateCover } from "@/lib/blog/ai/cover";
import { AiError, aiConfigError } from "@/lib/blog/ai/provider";
import { getBlogDb, queryPostBySlug } from "@/lib/blog/db";
import { saveCover } from "@/lib/blog/media";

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

  const post = queryPostBySlug(await getBlogDb(), slug);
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
    const subject = buildRegenPrompt({
      customPrompt: custom || undefined,
      title,
      excerpt,
      coverConcept: coverConcept || art.art.concept,
      existingPrompt: art.fluxPrompt,
    });
    const image = await generateCover(custom ? art.fluxPrompt : subject);
    const cover = saveCover(slug, image.bytes, image.ext);
    return NextResponse.json({
      cover,
      coverAlt: art.art.altText,
      coverConcept: art.art.concept,
      imagePrompt: art.fluxPrompt.slice(0, 500),
      coverMeta: {
        width: image.width,
        height: image.height,
        sourceWidth: image.sourceWidth,
        sourceHeight: image.sourceHeight,
        model: image.model,
        steps: image.steps,
        prompt: (custom || art.fluxPrompt).slice(0, 500),
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    if (!(err instanceof AiError)) console.error("[blog-ai]", err);
    const message = err instanceof AiError ? err.message : "The cover image could not be generated. Try again.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
