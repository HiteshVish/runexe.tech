import "server-only";
import { AiError, postJsonWithRetry } from "@/lib/blog/ai/provider";

export const FLUX_SCHNELL_MODEL = "@cf/black-forest-labs/flux-1-schnell";
export const FLUX_STEPS = 8 as const;
const IMAGE_TIMEOUT_MS = 90_000;
const USER_UNAVAILABLE = "Image generation is temporarily unavailable.";
const USER_UNCONFIGURED = "Image generation is not configured.";

export type CloudflareFluxRequest = {
  prompt: string;
  steps: typeof FLUX_STEPS;
};

export type CloudflareFluxResponse = {
  success?: boolean;
  result?: { image?: string };
  errors?: Array<{ code?: number; message?: string }>;
};

export type CloudflareFluxImage = {
  bytes: Buffer;
  model: typeof FLUX_SCHNELL_MODEL;
  steps: typeof FLUX_STEPS;
};

function logImage(fields: Record<string, string | number | boolean>): void {
  console.error(JSON.stringify({ event: "cloudflare-image", ...fields }));
}

export function cloudflareImageCredentials(): { accountId: string; apiToken: string } | null {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? "";
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() ?? "";
  if (!accountId || !apiToken) return null;
  return { accountId, apiToken };
}

/** Reads the base64 image from a Workers AI JSON body. Does not log the payload. */
export function fluxImageBytes(payload: unknown): Buffer | null {
  if (!payload || typeof payload !== "object") return null;
  const image = (payload as CloudflareFluxResponse).result?.image;
  if (typeof image !== "string") return null;
  const raw = image.includes(",") ? image.slice(image.indexOf(",") + 1) : image;
  const trimmed = raw.replace(/\s/g, "");
  if (!trimmed) return null;
  const bytes = Buffer.from(trimmed, "base64");
  return bytes.length >= 32 ? bytes : null;
}

/**
 * Server-side Workers AI call. The token stays in the Authorization header.
 * Browser cookies are not sent.
 */
export async function generateCloudflareFluxImage(prompt: string): Promise<CloudflareFluxImage> {
  const creds = cloudflareImageCredentials();
  if (!creds) {
    const missing = [
      process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ? "" : "CLOUDFLARE_ACCOUNT_ID",
      process.env.CLOUDFLARE_API_TOKEN?.trim() ? "" : "CLOUDFLARE_API_TOKEN",
    ].filter(Boolean);
    logImage({ error: "missing_env", missing: missing.join(",") });
    throw new AiError(USER_UNCONFIGURED, { code: "IMAGE_UNCONFIGURED" });
  }

  const body: CloudflareFluxRequest = {
    prompt: prompt.replace(/\s+/g, " ").trim().slice(0, 2000),
    steps: FLUX_STEPS,
  };
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.accountId)}/ai/run/${FLUX_SCHNELL_MODEL}`;

  let response: Response;
  try {
    response = await postJsonWithRetry(
      url,
      { Authorization: `Bearer ${creds.apiToken}` },
      body,
      "Cloudflare",
      IMAGE_TIMEOUT_MS,
    );
  } catch (err) {
    logImage({ error: err instanceof AiError ? err.code || "request_failed" : "request_failed" });
    throw new AiError(USER_UNAVAILABLE, { code: "IMAGE_UNAVAILABLE" });
  }

  const type = response.headers.get("content-type") ?? "";
  if (type.startsWith("image/")) {
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!response.ok || bytes.length < 32) {
      logImage({ error: "image_body", status: response.status });
      throw new AiError(USER_UNAVAILABLE, { code: "IMAGE_UNAVAILABLE" });
    }
    return { bytes, model: FLUX_SCHNELL_MODEL, steps: FLUX_STEPS };
  }

  const payload: unknown = await response.json().catch(() => null);
  const bytes = response.ok ? fluxImageBytes(payload) : null;
  if (!bytes) {
    const message =
      payload && typeof payload === "object"
        ? String((payload as CloudflareFluxResponse).errors?.[0]?.message ?? "")
            .replace(/\s+/g, " ")
            .slice(0, 160)
        : "";
    logImage({ error: "rejected", status: response.status, ...(message ? { message } : {}) });
    throw new AiError(USER_UNAVAILABLE, { code: "IMAGE_UNAVAILABLE" });
  }
  return { bytes, model: FLUX_SCHNELL_MODEL, steps: FLUX_STEPS };
}
