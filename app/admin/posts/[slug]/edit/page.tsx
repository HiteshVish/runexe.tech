import Link from "next/link";
import EditPostClientFallback from "@/components/admin/EditPostClientFallback";
import KeepDraftLocal from "@/components/admin/KeepDraftLocal";
import PostForm from "@/components/admin/PostForm";
import { requireAdminPage } from "@/lib/blog/admin-page-guard";
import { getPostAdmin } from "@/lib/blog/posts";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ generated?: string }>;
};

export default async function AdminEditPostPage({ params, searchParams }: Props) {
  await requireAdminPage();
  const { slug } = await params;
  const { generated } = await searchParams;
  const post = await getPostAdmin(slug);

  // On Vercel, generate may finish on another instance before remote DB sync is visible.
  // Fall back to the browser handoff instead of a hard 404.
  if (!post) {
    return (
      <>
        <KeepDraftLocal slug={slug} />
        <EditPostClientFallback slug={slug} generated={generated} />
      </>
    );
  }

  const isDraft = post.status === "draft";

  return (
    <>
      <div className="adm-head">
        <div>
          <h1 className="adm-title">
            Edit post <span className={isDraft ? "adm-pill adm-pill--draft" : "adm-pill adm-pill--live"}>{isDraft ? "Draft" : "Live"}</span>
          </h1>
          <p className="adm-lead">{post.title}</p>
        </div>
        <Link
          href={isDraft ? `/admin/posts/${slug}/preview` : `/blog/${slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="adm-btn adm-btn--primary"
        >
          View
        </Link>
      </div>

      {generated ? (
        <div className="adm-note" role="status">
          <strong>AI draft created.</strong> It is not public yet. Read it through, check every fact, edit anything you
          like, then choose “Save and publish”.
          {generated === "no-cover" || generated === "warning" ? (
            <> Review the generation warnings below before publishing.</>
          ) : null}
        </div>
      ) : null}

      {post.generationWarnings?.length ? (
        <div className="adm-err" role="status">
          <strong>Generation warnings</strong>
          <ul>
            {post.generationWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {post.researchStatus || post.qualityStatus ? (
        <p className="adm-hint" style={{ marginBottom: 16 }}>
          {post.researchStatus ? <>Research: <strong>{post.researchStatus}</strong>. </> : null}
          {post.qualityStatus ? (
            <>
              Quality: <strong>{post.qualityStatus}</strong>
              {post.qualityScore != null ? ` (${post.qualityScore})` : ""}.
            </>
          ) : null}
        </p>
      ) : null}

      <KeepDraftLocal slug={slug} post={post} />
      <PostForm initial={post} mode="edit" originalSlug={slug} />
    </>
  );
}
