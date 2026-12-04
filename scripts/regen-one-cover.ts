import { readFileSync } from "fs";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  if (!line || line.startsWith("#") || !line.includes("=")) continue;
  const i = line.indexOf("=");
  const k = line.slice(0, i);
  const v = line.slice(i + 1);
  if (!process.env[k]) process.env[k] = v;
}

const slug =
  process.argv[2] ||
  "the-ai-workload-shift-why-automation-changes-your-job-rather-than-reducing-it";

async function main() {
  const { getBlogDb, withBlogMutation, queryPostBySlug, upsertPost } = await import("../lib/blog/db");
  const { designCover } = await import("../lib/blog/ai/art-director");
  const { generateCover } = await import("../lib/blog/ai/cover");
  const { saveCover } = await import("../lib/blog/media");

  const db = await getBlogDb();
  const post = queryPostBySlug(db, slug);
  if (!post) {
    console.error("Post not found:", slug);
    process.exit(1);
  }

  console.log("Title:", post.title);
  const art = await designCover({
    title: post.title,
    excerpt: post.excerpt,
    coverConcept: post.coverConcept,
    imagePrompt: post.imagePrompt,
  });
  console.log("Prompt preview:", art.fluxPrompt.slice(0, 320));

  const image = await generateCover(art.fluxPrompt);
  const cover = await saveCover(slug, image.bytes, image.ext);
  console.log("Saved cover:", cover, `${image.width}x${image.height}`, "steps", image.steps);

  await withBlogMutation((database) => {
    const current = queryPostBySlug(database, slug);
    if (!current) throw new Error("missing post during save");
    upsertPost(database, {
      ...current,
      cover,
      coverAlt: art.art.altText || current.coverAlt,
      coverConcept: art.art.concept || current.coverConcept,
      imagePrompt: art.fluxPrompt.slice(0, 500),
      coverMeta: {
        width: image.width,
        height: image.height,
        sourceWidth: image.sourceWidth,
        sourceHeight: image.sourceHeight,
        model: image.model,
        steps: image.steps,
        prompt: art.fluxPrompt.slice(0, 500),
        generatedAt: new Date().toISOString(),
      },
    });
  });

  console.log("DB updated");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
