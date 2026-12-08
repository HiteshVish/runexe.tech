import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { resolveAdminSessionSecret } from "@/lib/blog/admin-defaults";
import { authenticateAdminUser } from "@/lib/blog/admin-users";
import { getBlogDb, persistDbAndSync } from "@/lib/blog/db";
import { StorageError } from "@/lib/blog/storage-error";

export { SESSION_COOKIE } from "@/lib/blog/admin-session";

const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7;

type SessionPayload = { email: string; exp: number };

/** Null when BLOG_ADMIN_SECRET is missing or shorter than 32 characters. */
export function adminAuthConfigError(): string | null {
  return resolveAdminSessionSecret() ? null : "Admin login is not configured.";
}

function getSecret(): string | null {
  return resolveAdminSessionSecret();
}

function sign(payloadB64: string): string | null {
  const secret = getSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function createSessionToken(email: string, maxAgeSec = SESSION_MAX_AGE_SEC): string | null {
  const payload: SessionPayload = {
    email,
    exp: Math.floor(Date.now() / 1000) + maxAgeSec,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = sign(payloadB64);
  if (!signature) return null;
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot < 0) return null;
  const payloadB64 = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payloadB64 || !sig) return null;

  try {
    const expected = sign(payloadB64);
    if (!expected) return null;
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as SessionPayload;
    if (!payload.email || typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sessionCookieOptions(maxAge = SESSION_MAX_AGE_SEC) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function clearSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
  };
}

/** Verifies credentials against the SQLite admin_users table only. Persists locks and last-login updates. */
export async function verifyAdminCredentials(
  email: string,
  password: string,
): Promise<{ ok: true; email: string; name: string } | { ok: false }> {
  const db = await getBlogDb();
  const user = authenticateAdminUser(db, email, password);
  try {
    await persistDbAndSync(db);
  } catch (err) {
    if (!(err instanceof StorageError)) throw err;
    console.error("[blog-admin] Login was not written to blog storage.");
  }
  if (!user) return { ok: false };
  return { ok: true, email: user.email, name: user.name };
}
