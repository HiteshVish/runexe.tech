import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { resolveAdminSessionSecret } from "@/lib/blog/admin-defaults";
import { SESSION_COOKIE, verifySessionTokenEdge } from "@/lib/blog/admin-session";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAdminPage = pathname.startsWith("/admin");
  const isAdminApi = pathname.startsWith("/api/admin");
  if (!isAdminPage && !isAdminApi) {
    return NextResponse.next();
  }

  const isLoginPage = pathname === "/admin/login";
  const isLoginApi = pathname === "/api/admin/login" && request.method === "POST";
  const isLogoutApi = pathname === "/api/admin/logout" && request.method === "POST";

  if (isLoginPage || isLoginApi || isLogoutApi) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const secret = resolveAdminSessionSecret(process.env.BLOG_ADMIN_SECRET);
  const ok = await verifySessionTokenEdge(token, secret);

  if (ok) {
    return NextResponse.next();
  }

  if (isAdminApi) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/admin/login", request.url);
  loginUrl.searchParams.set("from", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};