import { NextResponse } from "next/server";
import { isSameOriginAdminRequest } from "@/lib/blog/admin-guard";
import { SESSION_COOKIE, clearSessionCookieOptions } from "@/lib/blog/admin-auth";

export async function POST(request: Request) {
  if (!isSameOriginAdminRequest(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", clearSessionCookieOptions());
  return res;
}
