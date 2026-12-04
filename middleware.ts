import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { resolveAdminSessionSecret } from "@/lib/blog/admin-defaults";
import { SESSION_COOKIE, verifySessionTokenEdge } from "@/lib/blog/admin-session";
import { canonicalRedirectUrl } from "@/lib/seo/canonical-host";

function requestId(request: NextRequest): string {
  const incoming = request.headers.get("x-request-id")?.trim() ?? "";
  if (/^[A-Za-z0-9._:-]{8,80}$/.test(incoming)) return incoming;
  return crypto.randomUUID();
}

function withRequestId(response: NextResponse, id: string): NextResponse {
  response.headers.set("x-request-id", id);
  return response;
}

function blockedLegacyPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  if (lower === "/legacy" || lower.startsWith("/legacy/")) return true;
  if (/\.(php|db|sqlite|sql|env)$/.test(lower)) return true;
  if (lower === "/blog.db" || lower.endsWith("/blog.db")) return true;
  return false;
}

export async function middleware(request: NextRequest) {
  const id = requestId(request);
  if (blockedLegacyPath(request.nextUrl.pathname)) {
    return withRequestId(new NextResponse("Not found", { status: 404 }), id);
  }
  const target = canonicalRedirectUrl({
    host: request.headers.get("host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
  });
  if (target) return withRequestId(NextResponse.redirect(target, 301), id);

  const { pathname } = request.nextUrl;

  const isAdminPage = pathname.startsWith("/admin");
  const isAdminApi = pathname.startsWith("/api/admin");
  if (!isAdminPage && !isAdminApi) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-request-id", id);
    return withRequestId(NextResponse.next({ request: { headers: requestHeaders } }), id);
  }

  const isLoginPage = pathname === "/admin/login";
  const isLoginApi = pathname === "/api/admin/login" && request.method === "POST";
  const isLogoutApi = pathname === "/api/admin/logout" && request.method === "POST";

  if (isLoginPage || isLoginApi || isLogoutApi) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-request-id", id);
    return withRequestId(NextResponse.next({ request: { headers: requestHeaders } }), id);
  }

  const secret = resolveAdminSessionSecret(process.env.BLOG_ADMIN_SECRET);
  if (!secret) {
    if (isAdminApi) {
      return withRequestId(NextResponse.json({ error: "Admin login is not configured." }, { status: 503 }), id);
    }
    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return withRequestId(NextResponse.redirect(loginUrl), id);
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const ok = await verifySessionTokenEdge(token, secret);

  if (ok) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-request-id", id);
    return withRequestId(NextResponse.next({ request: { headers: requestHeaders } }), id);
  }

  if (isAdminApi) {
    return withRequestId(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), id);
  }

  const loginUrl = new URL("/admin/login", request.url);
  loginUrl.searchParams.set("from", pathname);
  return withRequestId(NextResponse.redirect(loginUrl), id);
}

export const config = {
  // Public pages need the host check. Admin and API routes stay in the same function
  // so the session gate below still runs after a www request is redirected.
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2)$).*)"],
};