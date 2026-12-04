import type { Database } from "sql.js";

const ENSURE = `CREATE TABLE IF NOT EXISTS storage_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
)`;

export function ensureRevisionTable(db: Database): void {
  db.run(ENSURE);
}

function readMeta(db: Database, key: string): number | null {
  ensureRevisionTable(db);
  const stmt = db.prepare("SELECT value FROM storage_meta WHERE key = ?");
  stmt.bind([key]);
  const found = stmt.step();
  const value = found ? Number(stmt.getAsObject().value) : null;
  stmt.free();
  if (value === null || !Number.isFinite(value) || value < 0) return found ? 0 : null;
  return Math.floor(value);
}

function writeMeta(db: Database, key: string, value: number): void {
  ensureRevisionTable(db);
  db.run(
    `INSERT INTO storage_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, String(value)],
  );
}

export function readRevision(db: Database): number {
  return readMeta(db, "revision") ?? 0;
}

/** D1 snapshot counter stored beside the SQLite revision. Zero when this file has not been stored that way. */
export function readSnapshotRevision(db: Database): number {
  return readMeta(db, "snapshot") ?? 0;
}

/** Revision of the remote copy this database was based on. Null when this file has never recorded one. */
export function readOriginRevision(db: Database): number | null {
  return readMeta(db, "origin");
}

export function setOriginRevision(db: Database, revision: number): void {
  writeMeta(db, "origin", revision);
}

export function bumpRevision(db: Database): number {
  const next = readRevision(db) + 1;
  writeMeta(db, "revision", next);
  return next;
}
