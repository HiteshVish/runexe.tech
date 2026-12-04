import { isCompressTargetSlug, landingMeta } from "@/lib/image/target-sizes";
import { ogContentType, ogSize, renderOgImage } from "@/lib/seo/og-image";

export const alt = "Image compressor by RunExe";
export const size = ogSize;
export const contentType = ogContentType;

export default async function Image({ params }: { params: Promise<{ size: string }> }) {
  const { size: slug } = await params;
  const meta = isCompressTargetSlug(slug) ? landingMeta(slug) : null;
  return renderOgImage({
    kicker: "Free tool",
    title: meta?.h1 ?? "Image Compressor",
    subtitle: meta?.lead ?? "Compress a photo in your browser. Nothing is uploaded.",
  });
}
