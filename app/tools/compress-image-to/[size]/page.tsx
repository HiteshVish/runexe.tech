import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ImageCompressorApp from "@/components/tools/ImageCompressor/ImageCompressorApp";
import JsonLd, { faqPage, graph, toolsCrumb, webAppAtPath } from "@/components/seo/JsonLd";
import ToolGuide from "@/components/seo/ToolGuide";
import { imageCompressorFaq, imageCompressorSections } from "@/lib/image/tool-content";
import {
  COMPRESS_TARGET_SLUGS,
  TARGET_BYTES,
  isCompressTargetSlug,
  landingMeta,
  type CompressTargetSlug,
} from "@/lib/image/target-sizes";
import { SITE_URL, pageMetadata } from "@/lib/seo/site";

type Props = { params: Promise<{ size: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return COMPRESS_TARGET_SLUGS.map((size) => ({ size }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { size } = await params;
  if (!isCompressTargetSlug(size)) return { robots: { index: false, follow: false } };
  const meta = landingMeta(size);
  return pageMetadata({
    title: meta.title,
    description: meta.description,
    path: meta.path,
  });
}

export default async function CompressImageToPage({ params }: Props) {
  const { size } = await params;
  if (!isCompressTargetSlug(size)) notFound();

  const meta = landingMeta(size);
  const bytes = TARGET_BYTES[size];
  const appLd = webAppAtPath({
    name: meta.h1,
    path: meta.path,
    description: meta.description,
    category: "MultimediaApplication",
    features: ["Compress toward a chosen file size", "Browser-only processing"],
  });

  return (
    <>
      <JsonLd data={graph(toolsCrumb(meta.h1, meta.path), appLd, faqPage(`${SITE_URL}${meta.path}`, imageCompressorFaq))} />
      <ImageCompressorApp
        headerTitle={meta.h1}
        headerLead={meta.lead}
        initialCompressionMode="target"
        initialTargetBytes={bytes}
        landingSlug={size as CompressTargetSlug}
      />
      <ToolGuide
        tool="image-compressor"
        intro={`Free online tool to compress images to about ${meta.h1.replace(/^Compress image to /i, "")} — no upload required.`}
        sections={imageCompressorSections}
        faq={imageCompressorFaq}
      />
    </>
  );
}