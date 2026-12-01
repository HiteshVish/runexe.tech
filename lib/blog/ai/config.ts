/**
 * AI credential resolution for blog generation (Gemini + Cloudflare Flux).
 *
 * Secrets must NOT be committed — GitHub Push Protection will reject the push.
 * Set them in:
 *   - local: `.env.local`
 *   - production (Vercel): Project Settings → Environment Variables
 * Optional local overrides: `lib/blog/ai/config.secrets.ts` (gitignored).
 */
import "server-only";

export const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";

type AiSecrets = {
  geminiApiKey?: string;
  cfAccountId?: string;
  cfApiToken?: string;
};

function loadOptionalSecrets(): AiSecrets {
  try {
    // Optional gitignored file for local convenience (never commit real keys).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("./config.secrets") as AiSecrets;
  } catch {
    return {};
  }
}

const fileSecrets = loadOptionalSecrets();

function pick(...values: Array<string | undefined>): string {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return "";
}

export function resolveGeminiApiKey(): string {
  return pick(process.env.GEMINI_API_KEY, fileSecrets.geminiApiKey);
}

export function resolveCfAccountId(): string {
  return pick(process.env.CF_ACCOUNT_ID, fileSecrets.cfAccountId);
}

export function resolveCfApiToken(): string {
  return pick(process.env.CF_API_TOKEN, fileSecrets.cfApiToken);
}

export function resolveGeminiModelBase(): string {
  return pick(process.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
}
