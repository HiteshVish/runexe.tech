"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";

function isPreviewPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return /\/admin\/posts\/[^/]+\/preview\/?$/.test(pathname);
}

export default function AdminLayoutBody({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === "/admin/login";
  const isPreview = isPreviewPath(pathname);

  useEffect(() => {
    document.body.classList.toggle("adm-preview-mode", isPreview);
    return () => document.body.classList.remove("adm-preview-mode");
  }, [isPreview]);

  if (isLogin) {
    return <>{children}</>;
  }

  // Live-style draft preview: no admin chrome — only the page's site header + draft toolbar.
  if (isPreview) {
    return <>{children}</>;
  }

  return (
    <div className="adm-root">
      <AdminNav />
      <main id="content" className="adm-main" tabIndex={-1}>{children}</main>
    </div>
  );
}
