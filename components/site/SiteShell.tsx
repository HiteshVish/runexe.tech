"use client";

import { usePathname } from "next/navigation";
import ClientErrorReporter from "@/components/site/ClientErrorReporter";
import SiteChrome from "@/components/site/SiteChrome";
import SiteFooter from "@/components/site/SiteFooter";

export default function SiteShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const admin = pathname?.startsWith("/admin");

  return (
    <>
      <ClientErrorReporter />
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      {!admin && <SiteChrome />}
      {admin ? children : <main id="content" tabIndex={-1}>{children}</main>}
      {!admin && <SiteFooter />}
    </>
  );
}