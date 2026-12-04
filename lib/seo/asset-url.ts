import { SITE_URL } from "@/lib/seo/site";

/** Absolute URL for a public image. Data URLs are omitted so they never enter metadata or JSON-LD. */
export function publicAssetUrl(src: string | undefined): string | undefined {
  if (!src || src.startsWith("data:")) return undefined;
  if (src.startsWith("https://") || src.startsWith("http://")) return src;
  if (src.startsWith("/")) return `${SITE_URL}${src}`;
  return undefined;
}

/** Editorial team bylines are the organization. A person's name stays a person, with no invented profile. */
export function schemaAuthor(name: string): { "@type": "Organization" | "Person"; name: string; url?: string } {
  if (/runexe/i.test(name) || /\bteam\b/i.test(name)) {
    return { "@type": "Organization", name, url: SITE_URL };
  }
  return { "@type": "Person", name };
}
