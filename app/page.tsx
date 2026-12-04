import HomePage from "@/components/home/HomePage";
import JsonLd, { faqPage, graph, organization, website } from "@/components/seo/JsonLd";
import { HOME_FAQ, LOGO_PATH, SITE_URL, WEBSITE_ID, pageMetadata } from "@/lib/seo/site";

const description =
  "RunExe Technology builds custom software, websites, AI automation, mobile apps and cloud products.";

export const metadata = pageMetadata({
  title: "RunExe Technology | Custom Software & AI Studio",
  description,
  path: "/",
});

export default function Page() {
  return (
    <>
      <JsonLd
        data={graph(
          organization,
          website,
          {
            "@type": "WebPage",
            "@id": `${SITE_URL}/#webpage`,
            url: `${SITE_URL}/`,
            name: "RunExe Technology | Custom Software & AI Studio",
            description,
            isPartOf: { "@id": WEBSITE_ID },
            about: { "@id": `${SITE_URL}/#organization` },
            primaryImageOfPage: { "@type": "ImageObject", url: `${SITE_URL}${LOGO_PATH}` },
          },
          {
            ...faqPage(`${SITE_URL}/`, HOME_FAQ),
            isPartOf: { "@id": WEBSITE_ID },
          },
        )}
      />
      <link rel="preload" as="image" href="/assets/logo-rx.webp" fetchPriority="high" />
      <link rel="preload" as="image" href="/assets/logo-rx-dark.webp" fetchPriority="high" />
      <HomePage />
    </>
  );
}
