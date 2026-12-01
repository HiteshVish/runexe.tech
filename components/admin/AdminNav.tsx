"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export default function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();
  const onPosts = pathname === "/admin" || pathname?.startsWith("/admin/posts");

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <header className="adm-top">
      <div className="adm-top-inner">
        <div className="adm-brand-block">
          <Link href="/admin" className="adm-brand">
            RunExe <span>Admin</span>
          </Link>
          <span className="adm-brand-sub">Blog workspace</span>
        </div>

        <nav className="adm-nav" aria-label="Admin">
          <div className="adm-nav-primary" role="group" aria-label="Workspace">
            <Link href="/admin" className={onPosts && pathname === "/admin" ? "is-active" : undefined}>
              Dashboard
            </Link>
            <Link href="/admin/posts/new" className={pathname === "/admin/posts/new" ? "is-active" : undefined}>
              New post
            </Link>
          </div>
          <div className="adm-nav-secondary" role="group" aria-label="Shortcuts">
            <Link href="/blog" target="_blank" rel="noopener noreferrer" className="adm-nav-ext">
              View blog
            </Link>
            <Link href="/" target="_blank" rel="noopener noreferrer" className="adm-nav-ext">
              Site
            </Link>
            <button type="button" className="adm-nav-logout" onClick={() => void logout()}>
              Log out
            </button>
          </div>
        </nav>
      </div>
    </header>
  );
}
