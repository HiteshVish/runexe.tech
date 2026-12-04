import path from "path";
import { createRequire } from "module";
import type { SqlJsStatic } from "sql.js";
import { createBackup } from "../lib/blog/backup";
import { StorageError } from "../lib/blog/storage-error";

const require = createRequire(import.meta.url);

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const dataDir = arg("--data") ?? process.env.BLOG_DATA_DIR ?? path.join(process.cwd(), "data");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dest = arg("--dest") ?? path.join(process.cwd(), "data", "backups", stamp);
  const publicDir = path.resolve(process.cwd(), "public");
  if (path.resolve(dest) === publicDir || path.resolve(dest).startsWith(`${publicDir}${path.sep}`)) {
    throw new StorageError("The backup could not be written.");
  }
  const initSqlJs = require("sql.js/dist/sql-wasm-inline.js") as () => Promise<SqlJsStatic>;
  const SQL = await initSqlJs();
  const manifest = createBackup(
    {
      dbPath: path.join(dataDir, "blog.db"),
      mediaDir: path.join(dataDir, "blog-media"),
      open: (bytes) => new SQL.Database(bytes),
    },
    dest,
  );
  console.log(`Backup written to ${dest}`);
  console.log(
    `posts=${manifest.posts} admin_users=${manifest.adminUsers} generation_runs=${manifest.generationRuns} media=${manifest.mediaFiles.length}`,
  );
}

main().catch((err) => {
  console.error(err instanceof StorageError ? err.message : "The backup could not be written.");
  process.exit(1);
});
