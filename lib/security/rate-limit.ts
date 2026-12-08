import "server-only";
import { createHash } from "crypto";
import { d1Configured, d1Query } from "@/lib/security/d1";

/**
 * Fixed-window counters.
 *
 * Cloudflare D1 is used when CF_D1_DATABASE_ID is set. A single UPSERT is atomic,
 * which Cloudflare KV is not: KV read-modify-write loses increments and can
 * take a minute to be visible in another region.
 *
 * When that database is not configured, the counter stays in memory for this
 * process, including on Vercel. Each instance counts separately. A configured
 * database that cannot be queried still refuses the request.
 */

const SCHEMA = `CREATE TABLE IF NOT EXISTS rate_buckets (
  bucket TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
)`;

/** Every live window in this app is at most one hour. Older rows are expired. */
export const RATE_BUCKET_RETENTION_MS = 2 * 60 * 60 * 1000;

export const DELETE_EXPIRED_RATE_BUCKETS_SQL =
  "DELETE FROM rate_buckets WHERE window_start + ?1 <= ?2";

/** Adds `cost` inside the current window, or starts a new window when it expired. */
export const UPSERT_RATE_BUCKET_SQL = `INSERT INTO rate_buckets (bucket, window_start, count)
VALUES (?1, ?2, ?3)
ON CONFLICT(bucket) DO UPDATE SET
  count = CASE
    WHEN rate_buckets.window_start + ?4 <= ?2 THEN ?3
    ELSE rate_buckets.count + ?3
  END,
  window_start = CASE
    WHEN rate_buckets.window_start + ?4 <= ?2 THEN ?2
    ELSE rate_buckets.window_start
  END
RETURNING count, window_start`;

export type RateBucket = { count: number; windowStartMs: number };

export type RateDecision = {
  allowed: boolean;
  retryAfterSec: number;
  bucket: RateBucket;
};

type MemoryRow = RateBucket;

const memoryBuckets = new Map<string, MemoryRow>();
let schemaReady: Promise<void> | null = null;
let schemaReadyAt = 0;

export function isProductionRuntime(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export function rateLimitBackend(): "d1" | "memory" | "unavailable" {
  if (d1Configured()) return "d1";
  return "memory";
}

export function bucketKey(scope: string, subject: string): string {
  return createHash("sha256").update(`${scope}\0${subject || "unknown"}`).digest("hex");
}

export function decideWindow(
  current: RateBucket | null,
  cost: number,
  limit: number,
  windowMs: number,
  now: number,
): RateDecision {
  const fresh = !current || now - current.windowStartMs >= windowMs;
  const count = fresh ? cost : current.count + cost;
  const windowStartMs = fresh ? now : current.windowStartMs;
  const bucket = { count, windowStartMs };
  if (count > limit) {
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - windowStartMs)) / 1000));
    return { allowed: false, retryAfterSec, bucket: fresh ? { count: 0, windowStartMs: now } : current };
  }
  return { allowed: true, retryAfterSec: 0, bucket };
}

function memoryPeek(key: string, windowMs: number, now: number): RateBucket | null {
  const row = memoryBuckets.get(key);
  if (!row || now - row.windowStartMs >= windowMs) return null;
  return row;
}

function memoryAdd(key: string, cost: number, windowMs: number, now: number): RateBucket {
  const current = memoryBuckets.get(key);
  const fresh = !current || now - current.windowStartMs >= windowMs;
  const next = {
    count: fresh ? cost : current.count + cost,
    windowStartMs: fresh ? now : current.windowStartMs,
  };
  memoryBuckets.set(key, next);
  return next;
}

async function ensureSchema(): Promise<void> {
  const now = Date.now();
  if (schemaReady && now - schemaReadyAt < 10 * 60 * 1000) {
    await schemaReady;
    return;
  }
  schemaReadyAt = now;
  schemaReady = (async () => {
    await d1Query(SCHEMA);
    await d1Query(DELETE_EXPIRED_RATE_BUCKETS_SQL, [RATE_BUCKET_RETENTION_MS, now]);
  })().catch((err) => {
    schemaReady = null;
    schemaReadyAt = 0;
    throw err;
  });
  await schemaReady;
}

async function d1Peek(key: string, windowMs: number, now: number): Promise<RateBucket | null> {
  await ensureSchema();
  const rows = await d1Query("SELECT count, window_start FROM rate_buckets WHERE bucket = ?1", [key]);
  const row = rows[0];
  if (!row) return null;
  const bucket = { count: Number(row.count), windowStartMs: Number(row.window_start) };
  if (!Number.isFinite(bucket.count) || !Number.isFinite(bucket.windowStartMs)) return null;
  if (now - bucket.windowStartMs >= windowMs) return null;
  return bucket;
}

async function d1Add(key: string, cost: number, windowMs: number, now: number): Promise<RateBucket> {
  await ensureSchema();
  const rows = await d1Query(UPSERT_RATE_BUCKET_SQL, [key, now, cost, windowMs]);
  const row = rows[0];
  return {
    count: Number(row?.count ?? cost),
    windowStartMs: Number(row?.window_start ?? now),
  };
}

export async function peekRateLimit(input: {
  scope: string;
  subject: string;
  limit: number;
  windowMs: number;
  now?: number;
}): Promise<{ configured: false } | { configured: true; decision: RateDecision }> {
  const now = input.now ?? Date.now();
  const backend = rateLimitBackend();
  if (backend === "unavailable") {
    console.error("[rate-limit] Refusing request. Production has no atomic rate-limit database.");
    return { configured: false };
  }
  const key = bucketKey(input.scope, input.subject);
  try {
    const current = backend === "d1"
      ? await d1Peek(key, input.windowMs, now)
      : memoryPeek(key, input.windowMs, now);
    const count = current?.count ?? 0;
    if (count >= input.limit) {
      const windowStartMs = current?.windowStartMs ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((input.windowMs - (now - windowStartMs)) / 1000));
      return {
        configured: true,
        decision: { allowed: false, retryAfterSec, bucket: current ?? { count, windowStartMs } },
      };
    }
    return {
      configured: true,
      decision: { allowed: true, retryAfterSec: 0, bucket: current ?? { count: 0, windowStartMs: now } },
    };
  } catch (err) {
    console.error("[rate-limit] Read failed", err instanceof Error ? err.name : "error");
    return { configured: false };
  }
}

export async function consumeRateLimit(input: {
  scope: string;
  subject: string;
  limit: number;
  windowMs: number;
  cost?: number;
  now?: number;
}): Promise<{ configured: false } | { configured: true; decision: RateDecision }> {
  const now = input.now ?? Date.now();
  const cost = input.cost ?? 1;
  const backend = rateLimitBackend();
  if (backend === "unavailable") {
    console.error("[rate-limit] Refusing request. Production has no atomic rate-limit database.");
    return { configured: false };
  }
  const key = bucketKey(input.scope, input.subject);
  try {
    const bucket = backend === "d1"
      ? await d1Add(key, cost, input.windowMs, now)
      : memoryAdd(key, cost, input.windowMs, now);
    if (bucket.count > input.limit) {
      const retryAfterSec = Math.max(1, Math.ceil((input.windowMs - (now - bucket.windowStartMs)) / 1000));
      return { configured: true, decision: { allowed: false, retryAfterSec, bucket } };
    }
    return { configured: true, decision: { allowed: true, retryAfterSec: 0, bucket } };
  } catch (err) {
    console.error("[rate-limit] Update failed", err instanceof Error ? err.name : "error");
    return { configured: false };
  }
}

export async function resetRateLimit(scope: string, subject: string): Promise<{ configured: boolean }> {
  const backend = rateLimitBackend();
  if (backend === "unavailable") return { configured: false };
  const key = bucketKey(scope, subject);
  try {
    if (backend === "d1") {
      await ensureSchema();
      await d1Query("DELETE FROM rate_buckets WHERE bucket = ?1", [key]);
    } else {
      memoryBuckets.delete(key);
    }
    return { configured: true };
  } catch (err) {
    console.error("[rate-limit] Reset failed", err instanceof Error ? err.name : "error");
    return { configured: false };
  }
}

export function resetMemoryRateLimitsForTests(): void {
  memoryBuckets.clear();
  schemaReady = null;
  schemaReadyAt = 0;
}
