import path from "path";
import { assertRestoreTarget, restoreBackup } from "../lib/blog/backup";
import { StorageError } from "../lib/blog/storage-error";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const from = arg("--from");
  const target = arg("--target");
  if (!from || !target) {
    console.error("Usage: tsx scripts/restore-blog.ts --from <backup-dir> --target <data-dir>");
    process.exit(1);
  }
  const live = process.env.BLOG_DATA_DIR ?? path.join(process.cwd(), "data");
  assertRestoreTarget(target, live, process.argv.includes("--confirm-live"));
  const manifest = restoreBackup(from, {
    dbPath: path.join(target, "blog.db"),
    mediaDir: path.join(target, "blog-media"),
  });
  console.log(`Restored to ${path.resolve(target)}`);
  console.log(
    `posts=${manifest.posts} admin_users=${manifest.adminUsers} generation_runs=${manifest.generationRuns} media=${manifest.mediaFiles.length}`,
  );
}

main().catch((err) => {
  console.error(err instanceof StorageError ? err.message : "The backup could not be restored.");
  process.exit(1);
});
