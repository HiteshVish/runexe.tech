import type { Database } from "sql.js";

/** Raw database size we will store. Base64 of this stays under D1's 2 MB row limit. */
export const MAX_SNAPSHOT_BYTES = 1_400_000;

export const SNAPSHOT_SCHEMA = `CREATE TABLE IF NOT EXISTS blog_snapshot (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  body TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`;

export type SnapshotWrite =
  | { ok: true; revision: number }
  | { ok: false; reason: "conflict" | "too-large" };

export function readSnapshot(db: Database): { revision: number; body: string } | null {
  db.run(SNAPSHOT_SCHEMA);
  const stmt = db.prepare("SELECT revision, body FROM blog_snapshot WHERE id = 1");
  const found = stmt.step();
  const row = found ? stmt.getAsObject() : null;
  stmt.free();
  if (!row) return null;
  return { revision: Number(row.revision), body: String(row.body) };
}

/**
 * Compare-and-swap write. expectedRevision 0 inserts the first row.
 * A concurrent writer that already moved the revision leaves this call as a conflict.
 */
export function writeSnapshot(
  db: Database,
  expectedRevision: number,
  body: string,
  now: string,
): SnapshotWrite {
  if (Buffer.byteLength(body) > MAX_SNAPSHOT_BYTES * 2) return { ok: false, reason: "too-large" };
  db.run(SNAPSHOT_SCHEMA);
  if (expectedRevision <= 0) {
    db.run(
      `INSERT INTO blog_snapshot (id, revision, body, updated_at)
       SELECT 1, 1, ?, ? WHERE NOT EXISTS (SELECT 1 FROM blog_snapshot WHERE id = 1)`,
      [body, now],
    );
    const created = readSnapshot(db);
    if (created && created.body === body) return { ok: true, revision: created.revision };
    return { ok: false, reason: "conflict" };
  }
  db.run(
    `UPDATE blog_snapshot SET revision = revision + 1, body = ?, updated_at = ? WHERE id = 1 AND revision = ?`,
    [body, now, expectedRevision],
  );
  const current = readSnapshot(db);
  if (current && current.revision === expectedRevision + 1 && current.body === body) {
    return { ok: true, revision: current.revision };
  }
  return { ok: false, reason: "conflict" };
}
