import { BLOG_DB_PATH, getBlogDb, resetBlogDbCache, seedPosts } from "../lib/blog/db";
import { SEED_POSTS } from "../lib/blog/seed-data";

async function main() {
  resetBlogDbCache();
  const db = await getBlogDb();
  const count = seedPosts(db, SEED_POSTS);
  // This replaces every post in the database, including ones created in the admin.
  console.log(`Reset ${BLOG_DB_PATH} to the ${count} seed posts`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
