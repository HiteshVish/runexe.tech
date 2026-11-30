"use client";

import { usePathname } from "next/navigation";
import SiteChrome from "@/components/site/SiteChrome";
import SiteFooter from "@/components/site/SiteFooter";

export default function SiteShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const admin = pathname?.startsWith("/admin");

  return (
    <>
      {!admin && <SiteChrome />}
      {children}
      {!admin && <SiteFooter />}
    </>
  );
}