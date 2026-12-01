import "server-only";
import sharp from "sharp";
import { resolveCfAccountId, resolveCfApiToken } from "@/lib/blog/ai/config";
import { AiError, postJsonWithRetry } from "@/lib/blog/ai/provider";
import { composeFluxCoverPrompt, metaphorFromTopic } from "@/lib/blog/ai/art-director";

const COVER_TIMEOUT_MS = 90_000;
const MAX_IMAGE_PROMPT = 2000;
const DEFAULT_FLUX = "@cf/black-forest-labs/flux-1-schnell";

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

function imageModel(): string {
  return process.env.CF_IMAGE_MODEL || DEFAULT_FLUX;
}

function imageSteps(): number {
  // Schnell defaults to 4; 6–8 usually gives cleaner composition for editorial covers.
  const n = Number(process.env.CF_IMAGE_STEPS ?? "6");
  if (!Number.isFinite(n)) return 6;
  return Math.min(8, Math.max(1, Math.round(n)));
}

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

  const targetW = 1376;
  const targetH = 774; // 16:9
  const out = await sharp(bytes)
    .resize(targetW, targetH, { fit: "cover", position: "attention" })
    .webp({ quality: 82 })
    .toBuffer();

  return { bytes: out, ext: "webp", width: targetW, height: targetH, sourceWidth, sourceHeight };
}

/** Asks Cloudflare Workers AI for a cover, then normalises to 16:9 WebP. */
export async function generateCover(subject: string): Promise<GeneratedCover> {
  const account = resolveCfAccountId();
  const token = resolveCfApiToken();
  if (!account || !token) throw new AiError("CF_ACCOUNT_ID or CF_API_TOKEN is not set.");

  const model = imageModel();
  const steps = imageSteps();
  const prompt = clean(subject).slice(0, MAX_IMAGE_PROMPT);

  const res = await postJsonWithRetry(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${model}`,
    { Authorization: `Bearer ${token}` },
    { prompt, steps },
    "Cloudflare AI",
    COVER_TIMEOUT_MS,
  );

  let bytes: Buffer | null = null;
  if (res.headers.get("content-type")?.startsWith("image/")) {
    bytes = Buffer.from(await res.arrayBuffer());
  } else {
    const data: unknown = await res.json().catch(() => null);
    const image =
      data && typeof data === "object" && data !== null && "result" in data
        ? (data as { result?: { image?: string } }).result?.image
        : undefined;
    if (res.ok && typeof image === "string") {
      bytes = Buffer.from(image, "base64");
    } else {
      const message =
        data && typeof data === "object" && data !== null && "errors" in data
          ? String((data as { errors?: Array<{ message?: string }> }).errors?.[0]?.message ?? "")
          : "";
      throw new AiError(`Cloudflare AI rejected the image request (${res.status})${message ? `: ${message}` : "."}`);
    }
  }

  const normalised = await normalizeCoverTo16x9(bytes);
  return {
    bytes: normalised.bytes,
    ext: normalised.ext,
    width: normalised.width,
    height: normalised.height,
    sourceWidth: normalised.sourceWidth,
    sourceHeight: normalised.sourceHeight,
    model,
    steps,
  };
}

/** Builds Flux prompt for regenerate while preserving custom user text as primary. */
export function buildRegenPrompt(input: {
  customPrompt?: string;
  title: string;
  excerpt: string;
  coverConcept?: string;
  existingPrompt?: string;
}): string {
  if (input.customPrompt?.trim()) {
    return composeFluxCoverPrompt({
      subject: input.customPrompt.trim(),
      title: input.title,
      excerpt: input.excerpt,
    });
  }
  const subject =
    input.existingPrompt?.trim() ||
    input.coverConcept?.trim() ||
    metaphorFromTopic(input.title, input.excerpt);
  // If existingPrompt already includes brand rules, keep it; otherwise compose.
  if (input.existingPrompt?.trim() && /no text|no letters|CRITICAL/i.test(input.existingPrompt)) {
    return input.existingPrompt.trim().slice(0, MAX_IMAGE_PROMPT);
  }
  return composeFluxCoverPrompt({
    subject,
    title: input.title,
    excerpt: input.excerpt,
  });
}
