import "server-only";
import { resolveCfAccountId, resolveCfApiToken } from "@/lib/blog/ai/config";
import { d1QueryDatabase } from "@/lib/security/d1";
import { MAX_SNAPSHOT_BYTES, SNAPSHOT_SCHEMA } from "@/lib/blog/snapshot";

/** Blog snapshots live in their own D1 database, never the rate-limit database. */
export function blogD1DatabaseId(): string | null {
  const id = process.env.CF_BLOG_D1_DATABASE_ID?.trim() ?? "";
  if (!id) return null;
  const rateLimitId = process.env.CF_D1_DATABASE_ID?.trim() ?? "";
  if (rateLimitId && id === rateLimitId) {
    console.error("[blog-db] Blog D1 database must be different from the rate-limit database.");
    return null;
  }
  return id;
}

export function blogD1Configured(): boolean {
  return Boolean(blogD1DatabaseId() && resolveCfAccountId() && resolveCfApiToken());
}

export type SnapshotPull =
  | { status: "empty" }
  | { status: "unavailable" }
  | { status: "ok"; bytes: Buffer; revision: number };

let snapshotReady = false;

async function ensureSnapshotTable(): Promise<void> {
  const id = blogD1DatabaseId();
  if (!id) throw new Error("D1 is not configured");
  if (snapshotReady) return;
  await d1QueryDatabase(id, SNAPSHOT_SCHEMA);
  snapshotReady = true;
}

export async function pullBlogSnapshot(): Promise<SnapshotPull> {
  const id = blogD1DatabaseId();
  if (!id) return { status: "unavailable" };
  try {
    await ensureSnapshotTable();
    const rows = await d1QueryDatabase(id, "SELECT revision, body FROM blog_snapshot WHERE id = 1");
    const row = rows[0];
    if (!row || typeof row.body !== "string" || !row.body) return { status: "empty" };
    const bytes = Buffer.from(row.body, "base64");
    const revision = Number(row.revision);
    if (!bytes.length || !Number.isFinite(revision)) return { status: "unavailable" };
    return { status: "ok", bytes, revision };
  } catch (err) {
    console.error("[blog-db] Snapshot read failed", err instanceof Error ? err.name : "error");
    snapshotReady = false;
    return { status: "unavailable" };
  }
}

export async function pushBlogSnapshot(
  bytes: Buffer,
  expectedRevision: number,
): Promise<"ok" | "conflict" | "unavailable" | "too-large"> {
  const id = blogD1DatabaseId();
  if (!id) return "unavailable";
  if (bytes.length > MAX_SNAPSHOT_BYTES) return "too-large";
  const body = bytes.toString("base64");
  const now = new Date().toISOString();
  try {
    await ensureSnapshotTable();
    if (expectedRevision <= 0) {
      const rows = await d1QueryDatabase(
        id,
        `INSERT INTO blog_snapshot (id, revision, body, updated_at)
         SELECT 1, 1, ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM blog_snapshot WHERE id = 1)
         RETURNING revision`,
        [body, now],
      );
      return rows.length ? "ok" : "conflict";
    }
    const rows = await d1QueryDatabase(
      id,
      `UPDATE blog_snapshot SET revision = revision + 1, body = ?1, updated_at = ?2
       WHERE id = 1 AND revision = ?3 RETURNING revision`,
      [body, now, expectedRevision],
    );
    return rows.length ? "ok" : "conflict";
  } catch (err) {
    console.error("[blog-db] Snapshot write failed", err instanceof Error ? err.name : "error");
    snapshotReady = false;
    return "unavailable";
  }
}
