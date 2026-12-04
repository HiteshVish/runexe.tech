import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveAdminSessionSecret } from "@/lib/blog/admin-defaults";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/blog/admin-auth";
import { findAdminUserByEmail, isAllowedAdminRole, type AdminUser } from "@/lib/blog/admin-users";
import { getBlogDb } from "@/lib/blog/db";

/** Same check as the admin APIs, for server pages. Sends the visitor to the login screen. */
export async function requireAdminPage(): Promise<AdminUser> {
  if (!resolveAdminSessionSecret()) redirect("/admin/login");
  const jar = await cookies();
  const session = verifySessionToken(jar.get(SESSION_COOKIE)?.value);
  if (!session) redirect("/admin/login");
  const db = await getBlogDb();
  const user = findAdminUserByEmail(db, session.email);
  if (!user || user.disabled || !isAllowedAdminRole(user.role)) redirect("/admin/login");
  return user;
}
