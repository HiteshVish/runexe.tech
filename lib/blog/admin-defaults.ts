/**
 * Built-in admin bootstrap (stored hashed in SQLite `admin_users` on first DB open).
 * Login credentials are NOT read from environment variables.
 *
 * Change the password later by updating the row in `admin_users` (or re-seed a fresh DB).
 */
export const DEFAULT_ADMIN_EMAIL = "runexe.tech@gmail.com";
export const DEFAULT_ADMIN_PASSWORD = "runexe.tech@gmail.com";
export const DEFAULT_ADMIN_NAME = "RunExe Admin";

/**
 * Session cookie signing secret.
 * Prefer BLOG_ADMIN_SECRET in env when you want to override; otherwise this fallback is used
 * so production works without configuring login-related env vars.
 */
export const DEFAULT_ADMIN_SESSION_SECRET = "runexe-blog-admin-session-secret-v1-change-in-prod";

/** Resolves the HMAC secret for admin sessions (Edge + Node safe). */
export function resolveAdminSessionSecret(envSecret = process.env.BLOG_ADMIN_SECRET): string {
  const fromEnv = envSecret?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  return DEFAULT_ADMIN_SESSION_SECRET;
}
