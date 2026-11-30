import Link from "next/link";
import JsonLd, { breadcrumbList, graph } from "@/components/seo/JsonLd";
import BlogExplorer from "@/components/blog/BlogExplorer";
import CtaBand from "@/components/blog/CtaBand";
import NewsletterForm from "@/components/blog/NewsletterForm";
import { ArrowIcon } from "@/components/blog/icons";
import PageMotion from "@/components/site/PageMotion";
import { formatPostDate, getFeaturedPost, getPosts } from "@/lib/blog/posts";
import { ORG_ID, SITE_URL, WEBSITE_ID, pageMetadata } from "@/lib/seo/site";
import "@/styles/blog.css";

const description =
  "Insights on artificial intelligence, business automation, custom software and digital transformation from the RunExe Technology team.";

export const metadata = pageMetadata({
  title: "Blog — AI, Automation & Business Technology Insights | RunExe",
  description,
  path: "/blog",
});

export default async function BlogPage() {
  // `f` is undefined only when every post is a draft or has been deleted.
  const [posts, f] = await Promise.all([getPosts(), getFeaturedPost()]);

  const ld = graph(
    {
      "@type": "Blog",
      "@id": `${SITE_URL}/blog#blog`,
      url: `${SITE_URL}/blog`,
      name: "RunExe Insights",
      description,
      isPartOf: { "@id": WEBSITE_ID },
      publisher: { "@id": ORG_ID },
      blogPost: posts.map((p) => ({
        "@type": "BlogPosting",
        "@id": `${SITE_URL}/blog/${p.slug}#article`,
        headline: p.title,
        url: `${SITE_URL}/blog/${p.slug}`,
        datePublished: p.date,
        image: `${SITE_URL}${p.cover}`,
        articleSection: p.category,
      })),
    },
    breadcrumbList([
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
    ]),
  );

  return (
    <div className="bl-page tool-page" id="blog-root">
      <JsonLd data={ld} />

      <BlogExplorer
        posts={posts}
        featuredSlug={f?.slug ?? ""}
        intro={
          <>
            <span className="bl-kicker">{"// RunExe Intelligence"}</span>
            <h1 className="bl-title" data-split>
              Insights for businesses that want to <span className="cr">move forward.</span>
            </h1>
            <p className="bl-lead">
              Explore the latest in artificial intelligence, emerging technology, business automation and digital
              transformation. Discover how technology can help your business operate smarter, scale faster and stay
              ahead.
            </p>
          </>
        }
        featured={
          f && <Link href={`/blog/${f.slug}`} className="bl-featured" data-reveal>
            <div className="bl-cover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.cover} alt={f.coverAlt} width={1376} height={768} loading="eager" decoding="async" />
            </div>
            <div className="bl-featured-body">
              <div>
                <div className="bl-featured-top">
                  <span className="bl-kicker">Featured article</span>
                  <span className="bl-pill">{f.category}</span>
                </div>
                <h2>{f.title}</h2>
                <p>{f.excerpt}</p>
              </div>
              <div className="bl-featured-foot">
                <span className="bl-meta">
                  <time dateTime={f.date}>{formatPostDate(f.date)}</time>
                  <span className="sep">•</span>
                  {f.readMinutes} min read
                </span>
                <span className="bl-btn bl-btn--primary">
                  Read article <ArrowIcon />
                </span>
              </div>
            </div>
          </Link>
        }
      />

      <div className="bl-wrap">
        <CtaBand />
      </div>

      <section className="bl-news">
        <div className="bl-wrap">
          <div className="bl-news-inner" data-reveal>
            <h2>Stay ahead of what&apos;s next.</h2>
            <p>Get practical business insights, AI innovations and technology updates delivered directly to your inbox.</p>
            <NewsletterForm />
          </div>
        </div>
      </section>

      <PageMotion rootId="blog-root" />
    </div>
  );
}
