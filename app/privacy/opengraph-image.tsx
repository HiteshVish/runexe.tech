import { ogContentType, ogSize, renderOgImage } from "@/lib/seo/og-image";

export const alt = "Privacy Policy — RunExe Technology";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return renderOgImage({
    kicker: "Legal",
    title: "Privacy Policy",
    subtitle: "What RunExe collects, what stays in the browser, and how to reach us.",
  });
}
