import { isPasswordLength, passwordLandingMeta, type PasswordLengthSlug } from "@/lib/password/length-landings";
import { ogContentType, ogSize, renderOgImage } from "@/lib/seo/og-image";

export const alt = "Password generator by RunExe";
export const size = ogSize;
export const contentType = ogContentType;

export default async function Image({ params }: { params: Promise<{ length: string }> }) {
  const { length } = await params;
  const meta = isPasswordLength(length) ? passwordLandingMeta(Number(length) as PasswordLengthSlug) : null;
  return renderOgImage({
    kicker: "Free tool",
    title: meta?.h1 ?? "Password Generator",
    subtitle: meta?.lead ?? "Random passwords generated in your browser.",
  });
}
