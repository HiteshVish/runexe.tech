import { createRequire } from "module";
import fs from "fs";
import path from "path";
import type { SqlJsStatic } from "sql.js";
import { inspectDatabase } from "../lib/blog/backup";
import { pushBlogSnapshot } from "../lib/blog/d1-snapshot";
import { StorageError } from "../lib/blog/storage-error";

const require = createRequire(import.meta.url);

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

/**
 * Inserts the first D1 blog snapshot from a sqlite file you have already checked.
 * A run without --apply prints the checksum and row counts and stores nothing.
 * Does nothing when a snapshot row already exists. Does not create the database.
 *
 * Usage:
 *   tsx --conditions=react-server scripts/seed-blog-snapshot.ts --from /path/blog.db
 *   tsx --conditions=react-server scripts/seed-blog-snapshot.ts --from /path/blog.db --apply --expect-sha256 <hex> --expect-posts <n>
 */
async function main() {
  const from = arg("--from");
  if (!from) {
    console.error(
      "Usage: tsx --conditions=react-server scripts/seed-blog-snapshot.ts --from <blog.db> [--apply --expect-sha256 <hex> --expect-posts <n>]",
    );
    process.exit(1);
  }
  const file = path.resolve(from);
  const live = path.resolve(process.env.BLOG_DATA_DIR ?? path.join(process.cwd(), "data"), "blog.db");
  const publicDir = path.resolve(process.cwd(), "public");
  if (file === live && !process.argv.includes("--confirm-file")) {
    throw new StorageError("Refusing to upload the live blog database.");
  }
  if (file === publicDir || file.startsWith(`${publicDir}${path.sep}`)) {
    throw new StorageError("Refusing to read a file inside the public folder.");
  }
  if (!fs.existsSync(file)) throw new StorageError("The blog database could not be read.");

  const bytes = fs.readFileSync(file);
  const initSqlJs = require("sql.js/dist/sql-wasm-inline.js") as () => Promise<SqlJsStatic>;
  const SQL = await initSqlJs();
  const inspection = inspectDatabase(bytes, (body) => new SQL.Database(body));
  console.log(`sha256=${inspection.sha256}`);
  console.log(
    `posts=${inspection.posts} admins=${inspection.adminUsers} generation_runs=${inspection.generationRuns}`,
  );

  if (!process.argv.includes("--apply")) {
    console.log("Dry run. Nothing was stored. Pass --apply with the checksum and post count to store the first snapshot.");
    return;
  }

  const expectHash = arg("--expect-sha256") ?? "";
  const expectPosts = Number(arg("--expect-posts"));
  if (expectHash !== inspection.sha256 || expectPosts !== inspection.posts) {
    throw new StorageError("Checksum or post count does not match. The snapshot was not stored.");
  }

  const written = await pushBlogSnapshot(bytes, 0);
  if (written !== "ok") {
    throw new StorageError("The snapshot was not stored. An existing row was left unchanged.");
  }
  console.log(`Stored the first snapshot (${bytes.length} bytes, posts=${inspection.posts}).`);
}

main().catch((err) => {
  console.error(err instanceof StorageError ? err.message : "The snapshot could not be stored.");
  process.exit(1);
});
