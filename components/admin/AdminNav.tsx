"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export default function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <header className="adm-top">
      <div className="adm-top-inner">
        <Link href="/admin" className="adm-brand">
          RunExe <span>Admin</span>
        </Link>
        <nav className="adm-nav" aria-label="Admin">
          <Link href="/admin" className={pathname === "/admin" ? "is-active" : undefined}>
            Posts
          </Link>
          <Link href="/admin/posts/new" className={pathname === "/admin/posts/new" ? "is-active" : undefined}>
            New post
          </Link>
          <Link href="/" target="_blank" rel="noopener noreferrer" className="adm-nav-ext">
            Back to site
          </Link>
          <Link href="/blog" target="_blank" rel="noopener noreferrer" className="adm-nav-ext">
            View blog
          </Link>
          <button type="button" onClick={() => void logout()}>
            Log out
          </button>
        </nav>
      </div>
    </header>
  );
}