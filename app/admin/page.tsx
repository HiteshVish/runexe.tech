import Link from "next/link";
import GenerateWithAi from "@/components/admin/GenerateWithAi";
import PostsTable from "@/components/admin/PostsTable";
import { getAllPostsAdmin } from "@/lib/blog/posts";

export default async function AdminDashboardPage() {
  const posts = await getAllPostsAdmin();
  const drafts = posts.filter((p) => p.status === "draft").length;
  const live = posts.length - drafts;

  return (
    <>
      <header className="adm-dashboard-head">
        <div>
          <h1 className="adm-title">Blog posts</h1>
          <p className="adm-lead">Manage drafts, preview how posts look on the site, and publish when ready.</p>
        </div>
        <Link href="/admin/posts/new" className="adm-btn adm-btn--primary">
          New post
        </Link>
      </header>

      <div className="adm-stats" role="group" aria-label="Post counts">
        <div className="adm-stat">
          <span className="adm-stat-value">{live}</span>
          <span className="adm-stat-label">Live</span>
        </div>
        <div className="adm-stat">
          <span className="adm-stat-value">{drafts}</span>
          <span className="adm-stat-label">Drafts</span>
        </div>
        <div className="adm-stat">
          <span className="adm-stat-value">{posts.length}</span>
          <span className="adm-stat-label">Total</span>
        </div>
      </div>

      <GenerateWithAi />
      <PostsTable posts={posts} />
    </>
  );
}