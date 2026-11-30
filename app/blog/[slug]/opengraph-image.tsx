import { getPost, getPosts } from "@/lib/blog/posts";
import { ogContentType, ogSize, renderOgImage } from "@/lib/seo/og-image";

export const alt = "RunExe Insights article";
export const size = ogSize;
export const contentType = ogContentType;

export async function generateStaticParams() {
  const posts = await getPosts();
  return posts.map((p) => ({ slug: p.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPost((await params).slug);
  return renderOgImage({
    kicker: post ? `RunExe Insights · ${post.category}` : "RunExe Insights",
    title: post?.title ?? "RunExe Insights",
    subtitle: post ? `${post.readMinutes} min read · ${post.excerpt}` : "The RunExe Technology blog.",
  });
}
