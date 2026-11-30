"use client";

import { usePathname } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";

export default function AdminLayoutBody({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === "/admin/login";
  // The draft preview uses the full page width, like the public article it imitates.
  const isPreview = pathname?.endsWith("/preview");

  if (isLogin) {
    return <>{children}</>;
  }

  if (isPreview) {
    return <div className="adm-root adm-root--preview">{children}</div>;
  }

  return (
    <div className="adm-root">
      <AdminNav />
      <main className="adm-main">{children}</main>
    </div>
  );
}
