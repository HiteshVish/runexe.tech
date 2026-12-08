import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BlogArticleSections from "@/components/blog/BlogArticleSections";
import JsonLd, { breadcrumbList, graph } from "@/components/seo/JsonLd";
import { getPost, getPosts } from "@/lib/blog/posts";
import { publicAssetUrl, schemaAuthor } from "@/lib/seo/asset-url";
import { ORG_ID, SITE_URL, WEBSITE_ID, pageMetadata } from "@/lib/seo/site";
import "@/styles/blog.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

// Posts published from the admin after the build render on demand; unknown slugs still 404.
export async function generateStaticParams() {
  const posts = await getPosts();
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return { robots: { index: false, follow: false } };
  const title = post.seoTitle?.trim() || `${post.title} | RunExe Blog`;
  const description = post.metaDescription?.trim() || post.excerpt;
  const base = pageMetadata({ title, description, path: `/blog/${post.slug}` });
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: "article",
      publishedTime: post.date,
      authors: [post.author],
      section: post.category,
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const post = await getPost((await params).slug);
  if (!post) notFound();

  const url = `${SITE_URL}/blog/${post.slug}`;

  const ld = graph(
    {
      "@type": "BlogPosting",
      "@id": `${url}#article`,
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      url,
      headline: post.title,
      description: post.excerpt,
      ...(publicAssetUrl(post.cover) ? { image: publicAssetUrl(post.cover) } : {}),
      datePublished: post.date,
      dateModified: /^\d{4}-\d{2}-\d{2}/.test(post.lastFactCheckedAt ?? "")
        ? (post.lastFactCheckedAt as string).slice(0, 10)
        : post.date,
      articleSection: post.category,
      timeRequired: `PT${post.readMinutes}M`,
      author: schemaAuthor(post.author),
      publisher: { "@id": ORG_ID },
      isPartOf: [{ "@id": `${SITE_URL}/blog#blog` }, { "@id": WEBSITE_ID }],
    },
    breadcrumbList([
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
      { name: post.title, path: `/blog/${post.slug}` },
    ]),
  );

  return (
    <>
      <JsonLd data={ld} />
      <BlogArticleSections post={post} url={url} />
    </>
  );
}
