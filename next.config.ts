import type { NextConfig } from "next";
import { CONTENT_SECURITY_POLICY } from "./lib/security/csp";

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: false,
  },
  images: {
    // WebP keeps photo covers and logos small without the slower AVIF encode.
    formats: ["image/webp"],
  },
  // Public URLs have no trailing slash. Next redirects /path/ to /path.
  trailingSlash: false,
  typescript: {
    ignoreBuildErrors: false,
  },
  serverExternalPackages: ["sql.js"],
  // Keep bundled SQLite + sql.js assets in serverless function traces (Vercel).
  outputFileTracingIncludes: {
    "/admin/**/*": ["./node_modules/sql.js/dist/**/*", "./data/blog.db"],
    "/api/admin/**/*": ["./node_modules/sql.js/dist/**/*", "./data/blog.db"],
    "/blog/**/*": ["./node_modules/sql.js/dist/**/*", "./data/blog.db"],
    "/sitemap.xml": ["./node_modules/sql.js/dist/**/*", "./data/blog.db"],
    "/media/blog/**/*": ["./data/blog-media/**/*", "./node_modules/sql.js/dist/**/*", "./data/blog.db"],
  },
  outputFileTracingExcludes: {
    "*": ["./legacy/**/*", "./tools/**/*", "./data/backups/**/*"],
  },
  transpilePackages: ["pdfjs-dist", "pdf-lib", "konva", "react-konva"],
  // Dynamic pages (the invoice tool) would otherwise stream <title>, description and
  // canonical into <body>; AI crawlers that do not run JavaScript would miss them.
  htmlLimitedBots: /.*/,
  async headers() {
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
    ];
    return [
      {
        source: "/:path*",
        headers: security,
      },
      {
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/admin",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/api/admin/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/tempmail/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/invoice/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/:path*.html", destination: "/:path*", permanent: true },
    ];
  },
};

export default nextConfig;