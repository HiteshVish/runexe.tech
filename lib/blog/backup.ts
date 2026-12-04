import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Database } from "sql.js";
import { countTable } from "@/lib/blog/rows";
import { StorageError } from "@/lib/blog/storage-error";

const MEDIA_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(jpg|png|webp)$/;

export type BackupManifest = {
  createdAt: string;
  sha256: string;
  posts: number;
  adminUsers: number;
  generationRuns: number;
  mediaFiles: string[];
};

export type DatabaseInspection = {
  sha256: string;
  posts: number;
  adminUsers: number;
  generationRuns: number;
};

export type BackupSource = {
  dbPath: string;
  mediaDir: string;
  open: (bytes: Buffer) => Database;
};

function mediaNames(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => MEDIA_NAME.test(name)).sort();
}

/** Opens a sqlite file, checks it has the blog tables, and returns the checksum and row counts. */
export function inspectDatabase(bytes: Buffer, open: (bytes: Buffer) => Database): DatabaseInspection {
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  let db: Database;
  try {
    db = open(bytes);
    db.exec("SELECT COUNT(*) FROM posts");
    db.exec("SELECT COUNT(*) FROM admin_users");
    db.exec("SELECT COUNT(*) FROM generation_runs");
  } catch {
    throw new StorageError("The blog database could not be read.");
  }
  try {
    return {
      sha256,
      posts: countTable(db, "posts"),
      adminUsers: countTable(db, "admin_users"),
      generationRuns: countTable(db, "generation_runs"),
    };
  } finally {
    db.close();
  }
}

export function createBackup(source: BackupSource, destDir: string): BackupManifest {
  if (!fs.existsSync(source.dbPath)) throw new StorageError("The blog database could not be read.");
  const bytes = fs.readFileSync(source.dbPath);
  let db: Database;
  try {
    db = source.open(bytes);
    db.exec("SELECT COUNT(*) FROM posts");
  } catch {
    throw new StorageError("The blog database could not be read.");
  }
  const manifest: BackupManifest = {
    createdAt: new Date().toISOString(),
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
    posts: countTable(db, "posts"),
    adminUsers: countTable(db, "admin_users"),
    generationRuns: countTable(db, "generation_runs"),
    mediaFiles: mediaNames(source.mediaDir),
  };
  db.close();
  fs.mkdirSync(destDir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(destDir, "blog.db"), bytes, { mode: 0o600 });
  fs.writeFileSync(path.join(destDir, "manifest.json"), JSON.stringify(manifest, null, 2), { mode: 0o600 });
  const mediaDest = path.join(destDir, "blog-media");
  fs.mkdirSync(mediaDest, { recursive: true, mode: 0o700 });
  for (const name of manifest.mediaFiles) {
    fs.copyFileSync(path.join(source.mediaDir, name), path.join(mediaDest, name));
  }
  return manifest;
}

export function restoreBackup(backupDir: string, target: { dbPath: string; mediaDir: string }): BackupManifest {
  const dbFile = path.join(backupDir, "blog.db");
  const manifestFile = path.join(backupDir, "manifest.json");
  if (!fs.existsSync(dbFile) || !fs.existsSync(manifestFile)) {
    throw new StorageError("The backup could not be read.");
  }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as BackupManifest;
  const bytes = fs.readFileSync(dbFile);
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== manifest.sha256) throw new StorageError("The backup could not be read.");
  fs.mkdirSync(path.dirname(target.dbPath), { recursive: true });
  const tmp = `${target.dbPath}.restore`;
  fs.writeFileSync(tmp, bytes, { mode: 0o600 });
  fs.renameSync(tmp, target.dbPath);
  fs.mkdirSync(target.mediaDir, { recursive: true });
  for (const name of manifest.mediaFiles) {
    if (!MEDIA_NAME.test(name)) continue;
    const from = path.join(backupDir, "blog-media", name);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(target.mediaDir, name));
  }
  return manifest;
}

/** Refuses to copy a backup onto the live data directory or into a public web folder. */
export function assertRestoreTarget(targetDir: string, liveDir: string, confirmed: boolean): void {
  const target = path.resolve(targetDir);
  const live = path.resolve(liveDir);
  const publicDir = path.resolve(process.cwd(), "public");
  if (target === publicDir || target.startsWith(`${publicDir}${path.sep}`)) {
    throw new StorageError("The backup could not be restored.");
  }
  if (target === live && !confirmed) throw new StorageError("The backup could not be restored.");
}
