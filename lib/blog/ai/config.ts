/**
 * AI credential resolution for blog generation (Gemini + Cloudflare Flux).
 * Values come only from the server environment. There are no built-in keys.
 */
import "server-only";

export const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";

function fromEnv(name: string): string {
  return process.env[name]?.trim() ?? "";
}

export function resolveGeminiApiKey(): string {
  return fromEnv("GEMINI_API_KEY");
}

export function resolveCfAccountId(): string {
  return fromEnv("CF_ACCOUNT_ID");
}

export function resolveCfApiToken(): string {
  return fromEnv("CF_API_TOKEN");
}

export function resolveGeminiModelBase(): string {
  return fromEnv("GEMINI_MODEL") || DEFAULT_GEMINI_MODEL;
}
