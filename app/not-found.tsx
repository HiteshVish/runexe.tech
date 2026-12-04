import type { Metadata } from "next";
import Link from "next/link";
import "@/styles/legal.css";

export const metadata: Metadata = {
  title: { absolute: "Page not found | RunExe" },
  description: "That address is not a public page on RunExe Technology.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="legal-page">
      <h1>Page not found</h1>
      <p>That address is not a public page on this site.</p>
      <p>
        <Link href="/">Home</Link>
        {" · "}
        <Link href="/tools">Free tools</Link>
        {" · "}
        <Link href="/blog">Blog</Link>
        {" · "}
        <Link href="/#contact">Contact</Link>
      </p>
    </main>
  );
}
