import Link from "next/link";
import GenerateWithAi from "@/components/admin/GenerateWithAi";
import PostsTable from "@/components/admin/PostsTable";
import { requireAdminPage } from "@/lib/blog/admin-page-guard";
import { getAllPostsAdmin } from "@/lib/blog/posts";

export default async function AdminDashboardPage() {
  await requireAdminPage();
  const posts = await getAllPostsAdmin();
  const drafts = posts.filter((p) => p.status === "draft").length;
  const live = posts.length - drafts;
  const needsReview = posts.filter(
    (p) =>
      p.status === "draft" &&
      (p.qualityStatus === "warning" ||
        p.researchStatus === "partial" ||
        p.researchStatus === "unavailable" ||
        (p.generationWarnings && p.generationWarnings.length > 0)),
  ).length;

  return (
    <>
      <header className="adm-dashboard-head">
        <div>
          <p className="adm-kicker">Blog control</p>
          <h1 className="adm-title">Dashboard</h1>
          <p className="adm-lead">
            Create drafts with AI or by hand, preview them like the live site, then publish when you are ready.
          </p>
        </div>
        <div className="adm-dashboard-actions">
          <Link href="/admin/posts/new" className="adm-btn adm-btn--quiet">
            Write manually
          </Link>
          <a href="#adm-generate" className="adm-btn adm-btn--primary">
            Generate with AI
          </a>
        </div>
      </header>

      <div className="adm-stats" role="group" aria-label="Post counts">
        <div className="adm-stat adm-stat--live">
          <span className="adm-stat-value">{live}</span>
          <span className="adm-stat-label">Live on site</span>
          <span className="adm-stat-hint">Visible to visitors</span>
        </div>
        <div className="adm-stat adm-stat--draft">
          <span className="adm-stat-value">{drafts}</span>
          <span className="adm-stat-label">Drafts</span>
          <span className="adm-stat-hint">Not public yet</span>
        </div>
        <div className="adm-stat">
          <span className="adm-stat-value">{needsReview}</span>
          <span className="adm-stat-label">Needs review</span>
          <span className="adm-stat-hint">Warnings or partial research</span>
        </div>
        <div className="adm-stat">
          <span className="adm-stat-value">{posts.length}</span>
          <span className="adm-stat-label">All posts</span>
          <span className="adm-stat-hint">Drafts + live</span>
        </div>
      </div>

      <ol className="adm-flow" aria-label="Recommended workflow">
        <li>
          <span>1</span>
          <div>
            <strong>Generate or write</strong>
            <p>Start from AI research or a blank post.</p>
          </div>
        </li>
        <li>
          <span>2</span>
          <div>
            <strong>Preview & edit</strong>
            <p>Check the live layout, cover, and facts.</p>
          </div>
        </li>
        <li>
          <span>3</span>
          <div>
            <strong>Publish</strong>
            <p>Only you can make a draft public.</p>
          </div>
        </li>
      </ol>

      <GenerateWithAi />

      <section className="adm-section" aria-labelledby="adm-posts-heading">
        <div className="adm-section-head">
          <div>
            <h2 id="adm-posts-heading" className="adm-section-title">
              Manage posts
            </h2>
            <p className="adm-hint">Filter, preview, edit, publish, or delete. Drafts never go live by themselves.</p>
          </div>
        </div>
        <PostsTable posts={posts} />
      </section>
    </>
  );
}
