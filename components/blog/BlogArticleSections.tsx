import Link from "next/link";
import ArticleView from "@/components/blog/ArticleView";
import CtaBand from "@/components/blog/CtaBand";
import PostCard from "@/components/blog/PostCard";
import { ArrowIcon } from "@/components/blog/icons";
import PageMotion from "@/components/site/PageMotion";
import { relatedPosts } from "@/lib/blog/posts";
import type { BlogPost } from "@/lib/blog/types";

type Props = {
  post: BlogPost;
  url: string;
  /** When false, omit the related-insights block (e.g. no other published posts). */
  showRelated?: boolean;
};

/** Article body plus related posts and CTA — shared by the public blog and admin live preview. */
export default async function BlogArticleSections({ post, url, showRelated = true }: Props) {
  const related = showRelated ? await relatedPosts(post, 3) : [];

  return (
    <div className="bl-page tool-page" id="article-root">
      <ArticleView post={post} url={url} />

      {related.length > 0 ? (
        <section className="ba-related" aria-labelledby="related-title">
          <div className="bl-wrap">
            <div className="ba-related-head">
              <div>
                <span className="bl-kicker">Keep reading</span>
                <h2 id="related-title">Related Insights</h2>
              </div>
              <Link href="/blog">
                View all insights <ArrowIcon />
              </Link>
            </div>
            <div className="bl-grid">
              {related.map((p) => (
                <PostCard key={p.slug} post={p} compact />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <div className="bl-wrap">
        <CtaBand />
      </div>

      <PageMotion rootId="article-root" />
    </div>
  );
}