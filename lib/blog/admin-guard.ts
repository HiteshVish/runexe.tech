import "server-only";
import { NextResponse } from "next/server";
import { resolveAdminSessionSecret } from "@/lib/blog/admin-defaults";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/blog/admin-auth";
import { findAdminUserByEmail, isAllowedAdminRole, type AdminUser } from "@/lib/blog/admin-users";
import { getBlogDb } from "@/lib/blog/db";

export type AdminGate =
  | { ok: true; user: AdminUser }
  | { ok: false; response: NextResponse };

function readCookie(request: Request, name: string): string | undefined {
  const withCookies = request as Request & { cookies?: { get: (key: string) => { value: string } | undefined } };
  const fromNext = withCookies.cookies?.get?.(name)?.value;
  if (fromNext) return fromNext;
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

/** Browser POSTs from the admin UI send Origin. A missing or foreign Origin is rejected. */
export function isSameOriginAdminRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwarded || request.headers.get("host") || "";
  return Boolean(host) && host === originHost;
}

function mutating(method: string): boolean {
  return method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
}

/**
 * Session check for private admin APIs. Call this inside every handler.
 * Middleware is only a first gate.
 */
export async function requireAdmin(request: Request): Promise<AdminGate> {
  if (mutating(request.method) && !isSameOriginAdminRequest(request)) {
    return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  if (!resolveAdminSessionSecret()) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Admin login is not configured." }, { status: 503 }),
    };
  }

  const session = verifySessionToken(readCookie(request, SESSION_COOKIE));
  if (!session) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const db = await getBlogDb();
  const user = findAdminUserByEmail(db, session.email);
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (user.disabled || !isAllowedAdminRole(user.role)) {
    return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { ok: true, user };
}
