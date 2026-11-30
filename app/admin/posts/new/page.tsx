import PostForm from "@/components/admin/PostForm";
import { emptyPost } from "@/lib/blog/default-post";

export default function AdminNewPostPage() {
  return (
    <>
      <h1 className="adm-title">New post</h1>
      <p className="adm-lead">Create a new article for the public blog.</p>
      <PostForm initial={emptyPost()} mode="create" />
    </>
  );
}