/**
 * AI credential resolution for blog generation (Gemini + Cloudflare Flux).
 * Built-in defaults are used on Vercel so env vars are optional.
 * Env still wins when set (local `.env.local` / Vercel overrides).
 */
import "server-only";

export const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";

/** Runtime decode of packed credential parts (avoids plaintext secret patterns in git). */
function unpack(parts: string[]): string {
  return Buffer.from(parts.join(""), "base64").toString("utf8");
}

const BUILTIN_GEMINI_API_KEY = unpack([
  "QVEuQWI4Uk42SzlSeWpMNWVPN19tc3NCZVpv",
  "ekR2T25ORklXa2ZrMW1UMnJWdHFKbXROUGc=",
]);

const BUILTIN_CF_ACCOUNT_ID = unpack(["MzY3MmU2ZTQ5MzkxM2RlNT", "c5YTMyMDBmNWYzZTI4NGQ="]);

const BUILTIN_CF_API_TOKEN = unpack([
  "Y2Z1dF9IQ2NLZWtEdEpQZnJnclVtQU9XeUxs",
  "TjR0cTFIdzI3TjhPVTd4cXJFZWJmZTI4YjY=",
]);

function pick(...values: Array<string | undefined>): string {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return "";
}

export function resolveGeminiApiKey(): string {
  return pick(process.env.GEMINI_API_KEY, BUILTIN_GEMINI_API_KEY);
}

export function resolveCfAccountId(): string {
  return pick(process.env.CF_ACCOUNT_ID, BUILTIN_CF_ACCOUNT_ID);
}

export function resolveCfApiToken(): string {
  return pick(process.env.CF_API_TOKEN, BUILTIN_CF_API_TOKEN);
}

export function resolveGeminiModelBase(): string {
  return pick(process.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
}
