import PostForm from "@/components/admin/PostForm";
import { requireAdminPage } from "@/lib/blog/admin-page-guard";
import { emptyPost } from "@/lib/blog/default-post";

export default async function AdminNewPostPage() {
  await requireAdminPage();
  return (
    <>
      <h1 className="adm-title">New post</h1>
      <p className="adm-lead">Create a new article for the public blog.</p>
      <PostForm initial={emptyPost()} mode="create" />
    </>
  );
}