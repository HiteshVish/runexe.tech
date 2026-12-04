import fs from "fs";
import path from "path";
import { createRequire } from "module";
import type { SqlJsStatic } from "sql.js";
import { applyBlogSchema } from "../lib/blog/db";
import { importRows, type RowDump } from "../lib/blog/rows";
import { StorageError } from "../lib/blog/storage-error";

const require = createRequire(import.meta.url);

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function liveDbPath(): string {
  const dir = process.env.BLOG_DATA_DIR ?? path.join(process.cwd(), "data");
  return path.resolve(dir, "blog.db");
}

async function main() {
  const from = arg("--from");
  const target = arg("--target");
  if (!from || !target) {
    console.error("Usage: tsx scripts/import-blog-rows.ts --from <rows.json> --target <new.db> [--apply]");
    process.exit(1);
  }
  if (path.resolve(target) === liveDbPath()) {
    throw new StorageError("Refusing to write the live blog database.");
  }
  const publicDir = path.resolve(process.cwd(), "public");
  if (path.resolve(target).startsWith(`${publicDir}${path.sep}`)) {
    throw new StorageError("Refusing to write into the public folder.");
  }
  const dump = JSON.parse(fs.readFileSync(from, "utf8")) as RowDump;
  const initSqlJs = require("sql.js/dist/sql-wasm-inline.js") as () => Promise<SqlJsStatic>;
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  applyBlogSchema(db);
  const result = importRows(db, dump);
  const again = importRows(db, dump);
  console.log(
    `Would insert posts=${result.inserted.posts} admin_users=${result.inserted.admin_users} generation_runs=${result.inserted.generation_runs}`,
  );
  console.log(
    `Duplicates skipped posts=${again.skipped.posts} admin_users=${again.skipped.admin_users} generation_runs=${again.skipped.generation_runs}`,
  );
  if (!process.argv.includes("--apply")) {
    console.log("Dry run only. Pass --apply to write a new database file.");
    db.close();
    return;
  }
  const bytes = Buffer.from(db.export());
  db.close();
  fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
  fs.writeFileSync(target, bytes, { mode: 0o600 });
  console.log(`Wrote ${path.resolve(target)}`);
}

main().catch((err) => {
  console.error(err instanceof StorageError ? err.message : "The import could not be completed.");
  process.exit(1);
});
