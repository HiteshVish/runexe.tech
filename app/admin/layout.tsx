import type { Metadata } from "next";
import AdminLayoutBody from "@/components/admin/AdminLayoutBody";
import "@/styles/admin.css";

// Admin pages read live data from SQLite and must never be prerendered at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminLayoutBody>{children}</AdminLayoutBody>;
}