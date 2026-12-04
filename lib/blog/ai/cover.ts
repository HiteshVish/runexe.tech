import "server-only";
import sharp from "sharp";
import { buildBlogImagePrompt } from "@/lib/blog/ai/blog-image-prompt";
import { FLUX_SCHNELL_MODEL, generateCloudflareFluxImage } from "@/lib/blog/ai/cloudflare-image";
import { AiError } from "@/lib/blog/ai/provider";

const MAX_IMAGE_PROMPT = 2000;

export type GeneratedCover = {
  bytes: Buffer;
  ext: "jpg" | "png" | "webp";
  width: number;
  height: number;
  model: string;
  steps: number;
  sourceWidth: number;
  sourceHeight: number;
};

function clean(v: string): string {
  return v.replace(/\s+/g, " ").trim();
}

/** Crops/resizes to 16:9 WebP suitable for blog cards and hero object-fit cover. */
export async function normalizeCoverTo16x9(bytes: Buffer): Promise<{
  bytes: Buffer;
  ext: "webp";
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
}> {
  const meta = await sharp(bytes).metadata();
  const sourceWidth = meta.width ?? 0;
  const sourceHeight = meta.height ?? 0;
  if (!sourceWidth || !sourceHeight) throw new AiError("Could not read image dimensions.");

  const targetW = 1920;
  const targetH = 1080;
  const out = await sharp(bytes)
    .resize(targetW, targetH, { fit: "cover", position: "attention", kernel: "lanczos3" })
    .webp({ quality: 92, effort: 6 })
    .toBuffer();

  return { bytes: out, ext: "webp", width: targetW, height: targetH, sourceWidth, sourceHeight };
}

/** Asks Cloudflare Workers AI for a cover, then normalises to 16:9 WebP. */
export async function generateCover(subject: string): Promise<GeneratedCover> {
  const prompt = clean(subject).slice(0, MAX_IMAGE_PROMPT);
  const image = await generateCloudflareFluxImage(prompt);
  const normalised = await normalizeCoverTo16x9(image.bytes);
  return {
    bytes: normalised.bytes,
    ext: normalised.ext,
    width: normalised.width,
    height: normalised.height,
    sourceWidth: normalised.sourceWidth,
    sourceHeight: normalised.sourceHeight,
    model: image.model || FLUX_SCHNELL_MODEL,
    steps: image.steps,
  };
}

/** Builds the Flux prompt for a saved post. A custom instruction stays in the scene. */
export function buildRegenPrompt(input: {
  customPrompt?: string;
  title: string;
  excerpt: string;
  coverConcept?: string;
  existingPrompt?: string;
}): string {
  return buildBlogImagePrompt({
    title: input.title,
    excerpt: input.excerpt,
    customPrompt: input.customPrompt,
    keywords: [input.coverConcept, input.existingPrompt].filter((item): item is string => Boolean(item?.trim())),
  });
}
