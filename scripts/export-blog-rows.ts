import fs from "fs";
import path from "path";
import { createRequire } from "module";
import type { SqlJsStatic } from "sql.js";
import { exportRows } from "../lib/blog/rows";
import { StorageError } from "../lib/blog/storage-error";

const require = createRequire(import.meta.url);

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const out = arg("--out");
  if (!out) {
    console.error("Usage: tsx scripts/export-blog-rows.ts --out <file.json> [--data <dir>]");
    process.exit(1);
  }
  const dataDir = arg("--data") ?? process.env.BLOG_DATA_DIR ?? path.join(process.cwd(), "data");
  const dbPath = path.join(dataDir, "blog.db");
  if (!fs.existsSync(dbPath)) throw new StorageError("The blog database could not be read.");
  const initSqlJs = require("sql.js/dist/sql-wasm-inline.js") as () => Promise<SqlJsStatic>;
  const SQL = await initSqlJs();
  const db = new SQL.Database(fs.readFileSync(dbPath));
  const dump = exportRows(db);
  db.close();
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(dump), { mode: 0o600 });
  console.log(
    `Exported posts=${dump.posts.length} admin_users=${dump.admin_users.length} generation_runs=${dump.generation_runs.length}`,
  );
  console.log("The file contains password hashes. Keep it private.");
}

main().catch((err) => {
  console.error(err instanceof StorageError ? err.message : "The blog database could not be read.");
  process.exit(1);
});
