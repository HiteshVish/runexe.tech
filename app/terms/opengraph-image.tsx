import { ogContentType, ogSize, renderOgImage } from "@/lib/seo/og-image";

export const alt = "Terms of Service — RunExe Technology";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return renderOgImage({
    kicker: "Legal",
    title: "Terms of Service",
    subtitle: "Rules for the website and the free tools, including their limits.",
  });
}
