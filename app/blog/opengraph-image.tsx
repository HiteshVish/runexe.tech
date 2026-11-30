import { ogContentType, ogSize, renderOgImage } from "@/lib/seo/og-image";

export const alt = "RunExe Insights — the RunExe Technology blog";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return renderOgImage({
    kicker: "RunExe Insights",
    title: "Insights for businesses that want to move forward.",
    subtitle: "AI, business automation, custom software and digital transformation.",
  });
}
