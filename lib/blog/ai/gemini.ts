import "server-only";
import { resolveGeminiApiKey } from "@/lib/blog/ai/config";
import { AiError, postJsonWithRetry, redactSecrets, resolveModel } from "@/lib/blog/ai/provider";

const TIMEOUT_MS = 60_000;
const RESEARCH_TIMEOUT_MS = 90_000;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type GeminiCallOptions = {
  role: "research" | "writer" | "editor";
  system: string;
  user: string;
  temperature: number;
  maxOutputTokens?: number;
  /** JSON schema object for Gemini responseSchema, or null for free text. */
  responseSchema?: Record<string, unknown> | null;
  /** Attempt Google Search grounding (research only). Never combine with responseSchema. */
  useGrounding?: boolean;
  timeoutMs?: number;
};

export type GeminiCallResult = {
  text: string;
  model: string;
  groundingUsed: boolean;
  usage: unknown;
  raw: unknown;
};

function extractText(data: unknown): { text: string; finishReason?: string; groundingUsed: boolean } {
  const candidate = isObject(data) && Array.isArray(data.candidates) ? data.candidates[0] : undefined;
  const parts =
    isObject(candidate) && isObject(candidate.content) && Array.isArray(candidate.content.parts)
      ? candidate.content.parts
      : [];
  const text = parts.map((p) => (isObject(p) && typeof p.text === "string" ? p.text : "")).join("");
  const finishReason = isObject(candidate) && typeof candidate.finishReason === "string" ? candidate.finishReason : undefined;
  const groundingMeta =
    isObject(candidate) &&
    (isObject(candidate.groundingMetadata) ||
      isObject(candidate.grounding_metadata) ||
      (isObject(data) && (isObject(data.groundingMetadata) || isObject(data.grounding_metadata))));
  return { text, finishReason, groundingUsed: Boolean(groundingMeta) };
}

async function generateOnce(
  url: string,
  key: string,
  body: Record<string, unknown>,
  timeoutMs: number,
  maxAttempts = 3,
): Promise<{ res: Response; data: unknown }> {
  const res = await postJsonWithRetry(url, { "x-goog-api-key": key }, body, "Gemini", timeoutMs, { maxAttempts });
  const data: unknown = await res.json().catch(() => null);
  return { res, data };
}

function errorMessage(data: unknown, status: number): string {
  const message =
    isObject(data) && isObject(data.error) && typeof data.error.message === "string" ? data.error.message : "";
  return `Gemini rejected the request (${status})${message ? `: ${redactSecrets(message)}` : "."}`;
}

/** Calls Gemini generateContent. Grounding is best-effort and falls back without tools. */
export async function callGemini(opts: GeminiCallOptions): Promise<GeminiCallResult> {
  const key = resolveGeminiApiKey();
  if (!key) throw new AiError("GEMINI_API_KEY is not set.", { code: "CONFIG" });
  const model = resolveModel(opts.role);

  // Grounding + responseSchema is unreliable on many tiers; keep them separate.
  const wantGrounding = Boolean(opts.useGrounding) && !opts.responseSchema;

  const generationConfig: Record<string, unknown> = {
    temperature: opts.temperature,
    maxOutputTokens: opts.maxOutputTokens ?? 8192,
  };
  if (opts.responseSchema) {
    generationConfig.responseMimeType = "application/json";
    generationConfig.responseSchema = opts.responseSchema;
  }

  const baseBody: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: "user", parts: [{ text: opts.user }] }],
    generationConfig,
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const timeout = opts.timeoutMs ?? (wantGrounding ? RESEARCH_TIMEOUT_MS : TIMEOUT_MS);

  let groundingAttempted = false;
  let groundingUsed = false;
  let res: Response;
  let data: unknown;

  if (wantGrounding) {
    groundingAttempted = true;
    const groundedBody = { ...baseBody, tools: [{ google_search: {} }] };
    // Single attempt: Search grounding often 429s; fall back immediately instead of burning quota.
    ({ res, data } = await generateOnce(url, key, groundedBody, timeout, 1));
    if (res.ok) {
      const extracted = extractText(data);
      if (extracted.text) {
        return {
          text: extracted.text,
          model,
          groundingUsed: extracted.groundingUsed || true,
          usage: isObject(data) ? data.usageMetadata : undefined,
          raw: data,
        };
      }
    }
    // Any grounding failure (429 quota, 400 tool unsupported, empty) → continue without tools.
    groundingUsed = false;
  }

  ({ res, data } = await generateOnce(url, key, baseBody, opts.timeoutMs ?? TIMEOUT_MS, 3));

  if (!res.ok) {
    const msg = errorMessage(data, res.status);
    const code = res.status === 429 ? "RATE_LIMIT" : res.status === 401 || res.status === 403 ? "AUTH" : "AI_ERROR";
    throw new AiError(
      groundingAttempted
        ? `${msg} Live web research was skipped after Search grounding failed.`
        : msg,
      { code },
    );
  }

  const extracted = extractText(data);
  if (!extracted.text) {
    throw new AiError(`Gemini returned no content${extracted.finishReason ? ` (${extracted.finishReason})` : ""}. Try again.`, {
      code: "EMPTY",
    });
  }

  return {
    text: extracted.text,
    model,
    groundingUsed,
    usage: isObject(data) ? data.usageMetadata : undefined,
    raw: data,
  };
}

export function parseJsonFromModel(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    const a0 = trimmed.indexOf("[");
    const a1 = trimmed.lastIndexOf("]");
    if (a0 >= 0 && a1 > a0) {
      return JSON.parse(trimmed.slice(a0, a1 + 1));
    }
    throw new AiError("Model returned incomplete JSON. Try again.", { code: "PARSE" });
  }
}
