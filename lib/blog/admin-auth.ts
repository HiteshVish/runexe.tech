import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { resolveAdminSessionSecret } from "@/lib/blog/admin-defaults";
import { authenticateAdminUser } from "@/lib/blog/admin-users";
import { getBlogDb, persistDbAndSync } from "@/lib/blog/db";
import { SESSION_COOKIE } from "@/lib/blog/admin-session";

export { SESSION_COOKIE } from "@/lib/blog/admin-session";

const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7;

type SessionPayload = { email: string; exp: number };

/** Login credentials live in SQLite; session signing always has a resolvable secret. */
export function adminAuthConfigError(): string | null {
  return null;
}

function getSecret(): string {
  return resolveAdminSessionSecret();
}

function sign(payloadB64: string): string {
  return createHmac("sha256", getSecret()).update(payloadB64).digest("base64url");
}

export function createSessionToken(email: string): string {
  const payload: SessionPayload = {
    email,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${payloadB64}.${sign(payloadB64)}`;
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

/** Verifies credentials against the SQLite admin_users table only. */
export async function verifyAdminCredentials(
  email: string,
  password: string,
): Promise<{ ok: true; email: string; name: string } | { ok: false }> {
  const db = await getBlogDb();
  const user = authenticateAdminUser(db, email, password);
  if (!user) return { ok: false };
  await persistDbAndSync(db);
  return { ok: true, email: user.email, name: user.name };
}
