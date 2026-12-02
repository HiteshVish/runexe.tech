import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
  verifyAdminCredentials,
} from "@/lib/blog/admin-auth";
import { ensureAdminUsersSeeded } from "@/lib/blog/admin-users";
import { getBlogDb, persistDbAndSync } from "@/lib/blog/db";

export async function POST(request: Request) {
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
    if (ensureAdminUsersSeeded(db)) await persistDbAndSync(db);

    const result = await verifyAdminCredentials(email, password);
    if (!result.ok) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const token = createSessionToken(result.email);
    const res = NextResponse.json({ ok: true, email: result.email, name: result.name });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return res;
  } catch (err) {
    console.error("[blog-admin] login failed", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Admin login failed on the server. Check that data/blog.db is available and writable.",
      },
      { status: 503 },
    );
  }
}
