import { NextResponse } from "next/server";
import { isSameOriginAdminRequest } from "@/lib/blog/admin-guard";
import {
  SESSION_COOKIE,
  adminAuthConfigError,
  createSessionToken,
  sessionCookieOptions,
  verifyAdminCredentials,
} from "@/lib/blog/admin-auth";
import { getBlogDb, persistDbAndSync } from "@/lib/blog/db";
import { StorageError } from "@/lib/blog/storage-error";
import { clientIpFromRequest, loginAttemptStatus, noteLoginFailure, noteLoginSuccess } from "@/lib/blog/login-rate-limit";

const GENERIC_AUTH_ERROR = "Invalid credentials";

async function persistLoginBestEffort(): Promise<void> {
  try {
    await persistDbAndSync(await getBlogDb());
  } catch (err) {
    if (!(err instanceof StorageError)) throw err;
    console.error("[blog-admin] Login was not written to blog storage.");
  }
}

export async function POST(request: Request) {
  if (!isSameOriginAdminRequest(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const configError = adminAuthConfigError();
  if (configError) {
    return NextResponse.json({ error: configError }, { status: 503 });
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = body.email?.trim() ?? "";
  const password = body.password ?? "";
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  try {
    const db = await getBlogDb();
    const ip = clientIpFromRequest(request);
    const status = await loginAttemptStatus(db, ip);
    if (!status.configured) {
      return NextResponse.json({ error: "Admin login is temporarily unavailable." }, { status: 503 });
    }
    if (!status.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Try again later.", retryAfterSec: status.retryAfterSec },
        { status: 429, headers: { "Retry-After": String(status.retryAfterSec) } },
      );
    }

    const result = await verifyAdminCredentials(email, password);
    if (!result.ok) {
      const failure = await noteLoginFailure(await getBlogDb(), ip);
      await persistLoginBestEffort();
      if (!failure.configured) {
        return NextResponse.json({ error: "Admin login is temporarily unavailable." }, { status: 503 });
      }
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
    }

    await noteLoginSuccess(await getBlogDb(), ip);
    await persistLoginBestEffort();

    const token = createSessionToken(result.email);
    if (!token) {
      return NextResponse.json({ error: "Admin login is not configured." }, { status: 503 });
    }
    const res = NextResponse.json({ ok: true, email: result.email, name: result.name });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return res;
  } catch (err) {
    console.error("[blog-admin] login failed", err instanceof Error ? err.name : "error");
    return NextResponse.json({ error: "Admin login failed. Try again later." }, { status: 503 });
  }
}
