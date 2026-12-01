import "server-only";
import {
  resolveCfAccountId,
  resolveCfApiToken,
  resolveGeminiApiKey,
  resolveGeminiModelBase,
} from "@/lib/blog/ai/config";

export class AiError extends Error {
  code?: string;
  details?: Record<string, unknown>;

  constructor(message: string, opts?: { code?: string; details?: Record<string, unknown> }) {
    super(message);
    this.name = "AiError";
    this.code = opts?.code;
    this.details = opts?.details;
  }
}

export function aiConfigError(): string | null {
  const checks: Array<[string, string]> = [
    ["GEMINI_API_KEY", resolveGeminiApiKey()],
    ["CF_ACCOUNT_ID", resolveCfAccountId()],
    ["CF_API_TOKEN", resolveCfApiToken()],
  ];
  const missing = checks.filter(([, value]) => !value).map(([name]) => name);
  return missing.length
    ? `AI generation is not configured. Set ${missing.join(", ")} in lib/blog/ai/config.ts (or env) and redeploy.`
    : null;
}

export function resolveModel(role: "research" | "writer" | "editor"): string {
  const base = resolveGeminiModelBase();
  const writer = process.env.GEMINI_WRITER_MODEL?.trim() || base;
  if (role === "writer") return writer;
  if (role === "research") return process.env.GEMINI_RESEARCH_MODEL?.trim() || writer;
  return process.env.GEMINI_EDITOR_MODEL?.trim() || writer;
}

export function redactSecrets(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [REDACTED]")
    .replace(/x-goog-api-key["']?\s*[:=]\s*["']?[^"'\s]+/gi, "x-goog-api-key:[REDACTED]")
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_KEY]")
    .replace(/AQ\.[A-Za-z0-9_\-]{20,}/g, "[REDACTED_KEY]");
}

export function logGeneration(event: {
  generationId: string;
  stage: string;
  durationMs: number;
  success: boolean;
  provider: string;
  model?: string;
  retryCount?: number;
  tokenUsage?: unknown;
  errorCode?: string;
}): void {
  const line = {
    ...event,
    ts: new Date().toISOString(),
  };
  console.info("[blog-ai]", JSON.stringify(line));
}

const BUSY = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;

export async function postJsonWithRetry(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  provider: string,
  timeoutMs: number,
  opts?: { maxAttempts?: number },
): Promise<Response> {
  const maxAttempts = Math.max(1, opts?.maxAttempts ?? MAX_ATTEMPTS);
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      throw new AiError(
        timedOut
          ? `${provider} did not answer within ${Math.round(timeoutMs / 1000)} seconds. Try again.`
          : `Could not reach ${provider}. Check the server's internet connection.`,
        { code: timedOut ? "TIMEOUT" : "NETWORK" },
      );
    }

    if (res.status === 401 || res.status === 403) {
      const text = redactSecrets(await res.text().catch(() => ""));
      throw new AiError(`${provider} authentication failed (${res.status}). ${text.slice(0, 120)}`, { code: "AUTH" });
    }

    if (!BUSY.has(res.status) || attempt === maxAttempts) return res;

    const retryAfter = Number(res.headers.get("retry-after"));
    await res.arrayBuffer().catch(() => undefined);
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : attempt * 2000 + Math.floor(Math.random() * 400);
    await new Promise((r) => setTimeout(r, waitMs));
  }
}
