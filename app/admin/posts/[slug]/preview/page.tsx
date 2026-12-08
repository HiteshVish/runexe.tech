import Link from "next/link";
import PreviewClientFallback from "@/components/admin/PreviewClientFallback";
import PublishButton from "@/components/admin/PublishButton";
import BlogArticleSections from "@/components/blog/BlogArticleSections";
import SiteChrome from "@/components/site/SiteChrome";
import SiteFooter from "@/components/site/SiteFooter";
import { requireAdminPage } from "@/lib/blog/admin-page-guard";
import { getPostAdmin, getPosts } from "@/lib/blog/posts";
import { SITE_URL } from "@/lib/seo/site";
import "@/styles/blog.css";

type Props = { params: Promise<{ slug: string }> };

/** Saved post rendered like the public article page (header, body, footer) for review before publish. */
export default async function AdminPreviewPage({ params }: Props) {
  await requireAdminPage();
  const { slug } = await params;
  const post = await getPostAdmin(slug);
  // The draft may exist only in the browser that generated it.
  if (!post) {
    const related = (await getPosts()).slice(0, 3);
    return <PreviewClientFallback slug={slug} related={related} />;
  }
  const isLive = post.status !== "draft";
  const url = `${SITE_URL}/blog/${post.slug}`;

  return (
    <div className="adm-preview-shell">
      <div className="adm-previewbar" role="region" aria-label="Draft preview controls">
        <div className="adm-previewbar-inner">
          <p>
            <span className={isLive ? "adm-pill adm-pill--live" : "adm-pill adm-pill--draft"}>
              {isLive ? "Live" : "Draft"}
            </span>{" "}
            {isLive
              ? "Currently live on the blog. This is how visitors see it."
              : "Preview only — not public until you publish."}
          </p>
          <div className="adm-actions">
            <Link href="/admin" className="adm-btn adm-btn--sm adm-btn--quiet">
              All posts
            </Link>
            <Link href={`/admin/posts/${slug}/edit`} className="adm-btn adm-btn--sm adm-btn--quiet">
              Edit
            </Link>
            <PublishButton
              slug={slug}
              title={post.title}
              isLive={isLive}
              className={isLive ? "adm-btn adm-btn--sm adm-btn--quiet" : "adm-btn adm-btn--sm adm-btn--primary"}
              redirectTo={isLive ? "/admin" : undefined}
            />
          </div>
        </div>
      </div>

      <SiteChrome />
      <div className="adm-preview-body">
        <BlogArticleSections post={post} url={url} />
      </div>
      <SiteFooter />
    </div>
  );
}
