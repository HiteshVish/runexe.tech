/**
 * Session cookie signing secret.
 * There is no built-in fallback. Set BLOG_ADMIN_SECRET to a random string of at least 32 characters.
 * Changing the secret invalidates every existing admin cookie, because the HMAC key no longer matches.
 */
export const MIN_ADMIN_SESSION_SECRET_LENGTH = 32;

/** Resolves the HMAC secret for admin sessions (Edge + Node safe). */
export function resolveAdminSessionSecret(envSecret = process.env.BLOG_ADMIN_SECRET): string | null {
  const fromEnv = envSecret?.trim() ?? "";
  if (fromEnv.length >= MIN_ADMIN_SESSION_SECRET_LENGTH) return fromEnv;
  return null;
}
