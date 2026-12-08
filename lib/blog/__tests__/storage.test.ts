import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import test from "node:test";
import { createRequire } from "module";
import type { SqlJsStatic } from "sql.js";
import { assertRestoreTarget, createBackup, inspectDatabase, restoreBackup } from "@/lib/blog/backup";
import { imageKind } from "@/lib/blog/image-file";
import { mediaAccess, resolveMediaFile, saveCover } from "@/lib/blog/media";
import { pullRemoteBlogOutcome } from "@/lib/blog/remote-db";
import { bumpRevision, readOriginRevision, readRevision, setOriginRevision } from "@/lib/blog/revision";
import { exportRows, importRows } from "@/lib/blog/rows";
import { readSnapshot, writeSnapshot } from "@/lib/blog/snapshot";
import { StorageError } from "@/lib/blog/storage-error";
import {
  chooseServerlessCatalog,
  decideDatabaseLoad,
  productionWritesAllowed,
  pushMatchesBase,
  serverlessWriteStore,
} from "@/lib/blog/sync-decision";
import { blogD1DatabaseId } from "@/lib/blog/d1-snapshot";

const require = createRequire(import.meta.url);

async function sql(): Promise<SqlJsStatic> {
  const initSqlJs = require("sql.js/dist/sql-wasm-inline.js") as () => Promise<SqlJsStatic>;
  return initSqlJs();
}

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "runexe-storage-"));
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

test("a failed remote read is read-only and is not replaced by the bundled database", () => {
  const failed = decideDatabaseLoad({
    serverless: true,
    remote: "unavailable",
    hasLocal: false,
    localRevision: 0,
    remoteRevision: 0,
    hasBundled: true,
  });
  assert.equal(failed.source, "empty");
  assert.equal(failed.allowPush, false);

  const newerLocal = decideDatabaseLoad({
    serverless: true,
    remote: "ok",
    hasLocal: true,
    localRevision: 4,
    remoteRevision: 3,
    hasBundled: true,
  });
  assert.equal(newerLocal.source, "local");
  assert.equal(newerLocal.allowPush, true);

  const remoteWins = decideDatabaseLoad({
    serverless: true,
    remote: "ok",
    hasLocal: true,
    localRevision: 3,
    remoteRevision: 5,
    hasBundled: true,
  });
  assert.equal(remoteWins.source, "remote");
  assert.equal(remoteWins.allowPush, true);
});

test("an upload is allowed only for the revision it was based on", () => {
  assert.equal(pushMatchesBase("empty", 0), true);
  assert.equal(pushMatchesBase(3, 3), true);
  assert.equal(pushMatchesBase(4, 3), false);
});

test("revision bump keeps the origin used for the next compare", async () => {
  const SQL = await sql();
  const db = new SQL.Database();
  assert.equal(readRevision(db), 0);
  assert.equal(readOriginRevision(db), null);
  setOriginRevision(db, 2);
  const next = bumpRevision(db);
  assert.equal(next, 1);
  assert.equal(readOriginRevision(db), 2);
  db.close();
});

test("two writers that share a snapshot revision cannot both commit", async () => {
  const SQL = await sql();
  const db = new SQL.Database();
  const first = writeSnapshot(db, 0, "one", "2026-12-04T00:00:00.000Z");
  const second = writeSnapshot(db, 0, "two", "2026-12-04T00:00:01.000Z");
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  if (!second.ok) assert.equal(second.reason, "conflict");
  const current = readSnapshot(db);
  assert.equal(current?.body, "one");
  const moved = writeSnapshot(db, 1, "three", "2026-12-04T00:00:02.000Z");
  assert.equal(moved.ok, true);
  const lost = writeSnapshot(db, 1, "four", "2026-12-04T00:00:03.000Z");
  assert.equal(lost.ok, false);
  db.close();
});

test("without D1 the shared catalog is preferred over the deployed database", () => {
  assert.equal(
    chooseServerlessCatalog({
      d1Configured: false,
      allowPush: false,
      hasLocal: true,
      localRevision: 4,
      sharedRevision: 4,
      hasBundled: true,
    }),
    "shared",
  );
  assert.equal(
    chooseServerlessCatalog({
      d1Configured: false,
      allowPush: false,
      hasLocal: true,
      localRevision: 6,
      sharedRevision: 4,
      hasBundled: true,
    }),
    "local",
  );
  assert.equal(
    chooseServerlessCatalog({
      d1Configured: false,
      allowPush: false,
      hasLocal: false,
      localRevision: 0,
      sharedRevision: null,
      hasBundled: true,
    }),
    "bundled",
  );
  assert.equal(
    chooseServerlessCatalog({
      d1Configured: true,
      allowPush: false,
      hasLocal: false,
      localRevision: 0,
      sharedRevision: 9,
      hasBundled: true,
    }),
    "empty",
  );
});

test("production blog writes use D1 or they are refused", () => {
  assert.equal(serverlessWriteStore(true), "d1");
  assert.equal(serverlessWriteStore(false), "refused");
});

test("an empty, missing, or unread snapshot cannot seed or upload the bundled database", () => {
  for (const remote of ["empty", "unavailable", "skipped"] as const) {
    assert.equal(productionWritesAllowed(remote), false);
    const decision = decideDatabaseLoad({
      serverless: true,
      remote,
      hasLocal: false,
      localRevision: 0,
      remoteRevision: 0,
      hasBundled: true,
    });
    assert.equal(decision.source, "empty");
    assert.equal(decision.allowPush, false);
    const warm = decideDatabaseLoad({
      serverless: true,
      remote,
      hasLocal: true,
      localRevision: 9,
      remoteRevision: 0,
      hasBundled: true,
    });
    assert.equal(warm.source, "local");
    assert.equal(warm.allowPush, false);
  }
  assert.equal(productionWritesAllowed("ok"), true);
});

test("database inspection reports the checksum and counts and rejects a corrupt file", async () => {
  const SQL = await sql();
  const db = new SQL.Database();
  db.run("CREATE TABLE posts (slug TEXT PRIMARY KEY)");
  db.run("CREATE TABLE admin_users (email TEXT PRIMARY KEY)");
  db.run("CREATE TABLE generation_runs (id TEXT PRIMARY KEY)");
  db.run("INSERT INTO posts (slug) VALUES ('one')");
  const bytes = Buffer.from(db.export());
  db.close();
  const inspection = inspectDatabase(bytes, (body) => new SQL.Database(body));
  assert.equal(inspection.posts, 1);
  assert.equal(inspection.adminUsers, 0);
  assert.equal(inspection.generationRuns, 0);
  assert.match(inspection.sha256, /^[a-f0-9]{64}$/);
  assert.throws(() => inspectDatabase(Buffer.from("not a database"), (body) => new SQL.Database(body)), StorageError);
});

test("KV revision check is not atomic across two writers", () => {
  // uploadDatabase re-reads, calls pushMatchesBase, then PUT. Those are separate requests.
  let kv: { revision: number; body: string } = { revision: 4, body: "original" };
  const put = (body: string) => {
    kv = { revision: kv.revision + 1, body };
  };

  const readA = kv.revision;
  const readB = kv.revision;
  assert.equal(pushMatchesBase(readA, 4), true);
  assert.equal(pushMatchesBase(readB, 4), true);
  put("writer-a");
  put("writer-b");
  assert.equal(kv.body, "writer-b");
  assert.equal(kv.revision, 6);

  // A later writer that re-reads after the first PUT is rejected. The gap is only the overlap.
  assert.equal(pushMatchesBase(kv.revision, readA), false);
});

test("row import skips a duplicate slug and does not overwrite it", async () => {
  const SQL = await sql();
  const db = new SQL.Database();
  db.run("CREATE TABLE posts (slug TEXT PRIMARY KEY, title TEXT, status TEXT)");
  db.run("CREATE TABLE admin_users (email TEXT PRIMARY KEY, password_hash TEXT)");
  db.run("CREATE TABLE generation_runs (id TEXT PRIMARY KEY, status TEXT)");
  db.run("INSERT INTO posts (slug, title, status) VALUES ('hello', 'Original', 'draft')");
  const dump = exportRows(db);
  dump.posts.push({ slug: "hello", title: "Replacement", status: "published" });
  dump.posts.push({ slug: "second", title: "New", status: "draft" });
  const result = importRows(db, dump);
  assert.equal(result.skipped.posts, 2);
  assert.equal(result.inserted.posts, 1);
  const stmt = db.prepare("SELECT title FROM posts WHERE slug = 'hello'");
  stmt.step();
  assert.equal(stmt.getAsObject().title, "Original");
  stmt.free();
  db.close();
});

test("backup restore round-trips counts and rejects a damaged backup", async () => {
  const SQL = await sql();
  const source = tempDir();
  const backup = tempDir();
  const restored = tempDir();
  const db = new SQL.Database();
  db.run("CREATE TABLE posts (slug TEXT PRIMARY KEY, title TEXT)");
  db.run("CREATE TABLE admin_users (email TEXT PRIMARY KEY)");
  db.run("CREATE TABLE generation_runs (id TEXT PRIMARY KEY)");
  db.run("INSERT INTO posts (slug, title) VALUES ('one', 'One')");
  db.run("INSERT INTO admin_users (email) VALUES ('editor@example.com')");
  fs.mkdirSync(path.join(source, "blog-media"), { recursive: true });
  fs.writeFileSync(path.join(source, "blog-media", "cover-abc.webp"), PNG);
  fs.writeFileSync(path.join(source, "blog-media", "../evil.txt"), "no");
  fs.writeFileSync(path.join(source, "blog.db"), Buffer.from(db.export()));
  db.close();

  const manifest = createBackup(
    {
      dbPath: path.join(source, "blog.db"),
      mediaDir: path.join(source, "blog-media"),
      open: (bytes) => new SQL.Database(bytes),
    },
    backup,
  );
  assert.equal(manifest.posts, 1);
  assert.equal(manifest.adminUsers, 1);
  assert.equal(manifest.mediaFiles.length, 1);
  assert.equal(fs.statSync(path.join(backup, "blog.db")).mode & 0o777, 0o600);

  const restoredManifest = restoreBackup(backup, {
    dbPath: path.join(restored, "blog.db"),
    mediaDir: path.join(restored, "blog-media"),
  });
  assert.equal(restoredManifest.posts, 1);
  const check = new SQL.Database(fs.readFileSync(path.join(restored, "blog.db")));
  const count = check.exec("SELECT COUNT(*) FROM posts")[0].values[0][0];
  assert.equal(Number(count), 1);
  assert.equal(fs.existsSync(path.join(restored, "blog-media", "cover-abc.webp")), true);
  check.close();

  const manifestPath = path.join(backup, "manifest.json");
  const damaged = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { sha256: string };
  damaged.sha256 = "0".repeat(64);
  fs.writeFileSync(manifestPath, JSON.stringify(damaged));
  assert.throws(() => restoreBackup(backup, { dbPath: path.join(restored, "other.db"), mediaDir: restored }), StorageError);
});

test("a corrupt database is not backed up", async () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, "blog.db"), Buffer.from("not a database"));
  assert.throws(
    () =>
      createBackup(
        {
          dbPath: path.join(dir, "blog.db"),
          mediaDir: path.join(dir, "missing"),
          open: (bytes) => {
            const init = require("sql.js/dist/sql-wasm-inline.js") as () => Promise<SqlJsStatic>;
            throw new Error(String(bytes.length || init));
          },
        },
        path.join(dir, "out"),
      ),
    StorageError,
  );
});

test("restore refuses the public folder and the live data folder", () => {
  const live = path.join(process.cwd(), "data");
  assert.throws(() => assertRestoreTarget(path.join(process.cwd(), "public"), live, true), StorageError);
  assert.throws(() => assertRestoreTarget(live, live, false), StorageError);
  assert.doesNotThrow(() => assertRestoreTarget(path.join(os.tmpdir(), "runexe-restore-ok"), live, false));
});

test("image bytes must match a supported type and a safe name", () => {
  assert.equal(imageKind(PNG), "png");
  assert.equal(imageKind(Buffer.from("not an image!!")), null);
  assert.equal(imageKind(Buffer.alloc(2_000_001, 1)), null);
  assert.equal(resolveMediaFile("../secret.png"), null);
  assert.equal(resolveMediaFile("cover/secret.png"), null);
  assert.equal(mediaAccess({ bundled: false, referencedByPublished: false, admin: false }), "hidden");
  assert.equal(mediaAccess({ bundled: true, referencedByPublished: false, admin: false }), "public");
  assert.equal(mediaAccess({ bundled: false, referencedByPublished: true, admin: false }), "public");
  assert.equal(mediaAccess({ bundled: false, referencedByPublished: false, admin: true }), "private");
});

test("blog storage stays off when its environment variables are missing or collide", () => {
  const previousBlog = process.env.CF_BLOG_D1_DATABASE_ID;
  const previousRate = process.env.CF_D1_DATABASE_ID;
  delete process.env.CF_BLOG_D1_DATABASE_ID;
  assert.equal(blogD1DatabaseId(), null);
  process.env.CF_BLOG_D1_DATABASE_ID = "blog-db";
  process.env.CF_D1_DATABASE_ID = "blog-db";
  assert.equal(blogD1DatabaseId(), null);
  process.env.CF_D1_DATABASE_ID = "rate-db";
  assert.equal(blogD1DatabaseId(), "blog-db");
  if (previousBlog === undefined) delete process.env.CF_BLOG_D1_DATABASE_ID;
  else process.env.CF_BLOG_D1_DATABASE_ID = previousBlog;
  if (previousRate === undefined) delete process.env.CF_D1_DATABASE_ID;
  else process.env.CF_D1_DATABASE_ID = previousRate;
});

test("local development does not contact Cloudflare for the blog database", async () => {
  const previousVercel = process.env.VERCEL;
  const previousLambda = process.env.AWS_LAMBDA_FUNCTION_NAME;
  delete process.env.VERCEL;
  delete process.env.AWS_LAMBDA_FUNCTION_NAME;
  const calls: string[] = [];
  const original = global.fetch;
  global.fetch = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    throw new Error("fetch should not run");
  }) as typeof fetch;
  try {
    const outcome = await pullRemoteBlogOutcome();
    assert.equal(outcome.status, "skipped");
    assert.equal(calls.length, 0);
  } finally {
    global.fetch = original;
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousLambda === undefined) delete process.env.AWS_LAMBDA_FUNCTION_NAME;
    else process.env.AWS_LAMBDA_FUNCTION_NAME = previousLambda;
  }
});

test("a valid cover is stored under the blog media folder", async () => {
  const previous = process.env.BLOG_DATA_DIR;
  const previousVercel = process.env.VERCEL;
  const previousBucket = process.env.CF_R2_BUCKET;
  const dir = tempDir();
  process.env.BLOG_DATA_DIR = dir;
  delete process.env.VERCEL;
  delete process.env.CF_R2_BUCKET;
  try {
    const url = await saveCover("My Post!", PNG, "png");
    assert.match(url, /^\/media\/blog\/my-post-[a-z0-9]+\.png$/);
    const name = url.slice("/media/blog/".length);
    assert.equal(fs.existsSync(path.join(dir, "blog-media", name)), true);
    await assert.rejects(saveCover("bad", Buffer.from("not-an-image-here"), "png"), StorageError);
  } finally {
    if (previous === undefined) delete process.env.BLOG_DATA_DIR;
    else process.env.BLOG_DATA_DIR = previous;
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousBucket === undefined) delete process.env.CF_R2_BUCKET;
    else process.env.CF_R2_BUCKET = previousBucket;
  }
});
