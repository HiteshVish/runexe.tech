import "server-only";
import { createHash } from "crypto";
import type { Database } from "sql.js";
import { clientIpFromRequest } from "@/lib/security/client-ip";
import { consumeRateLimit, isProductionRuntime, peekRateLimit, resetRateLimit } from "@/lib/security/rate-limit";

export { clientIpFromRequest };

/** Failed logins per IP. Production uses the atomic D1 counter. Local runs use SQLite. */
export const LOGIN_FAILURE_LIMIT = 8;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export type LoginBucket = { count: number; windowStartMs: number };

export type LoginWindowDecision = {
  allowed: boolean;
  retryAfterSec: number;
  bucket: LoginBucket;
};

export type LoginLimitDecision = LoginWindowDecision & {
  configured: boolean;
};

function unconfigured(now: number): LoginLimitDecision {
  return { configured: false, allowed: false, retryAfterSec: 0, bucket: { count: 0, windowStartMs: now } };
}

export function hashLoginIp(ip: string): string {
  return createHash("sha256").update(ip || "unknown").digest("hex");
}

/** Pure window decision so tests can simulate many instances reading the same bucket. */
export function decideLoginAttempt(
  current: LoginBucket | null,
  now: number,
  limit = LOGIN_FAILURE_LIMIT,
  windowMs = LOGIN_WINDOW_MS,
): LoginWindowDecision {
  if (!current || now - current.windowStartMs >= windowMs) {
    return { allowed: true, retryAfterSec: 0, bucket: { count: 0, windowStartMs: now } };
  }
  if (current.count >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - current.windowStartMs)) / 1000));
    return { allowed: false, retryAfterSec, bucket: current };
  }
  return { allowed: true, retryAfterSec: 0, bucket: current };
}

export function nextFailureBucket(current: LoginBucket | null, now: number): LoginBucket {
  const decision = decideLoginAttempt(current, now);
  if (!decision.allowed) return decision.bucket;
  return { count: decision.bucket.count + 1, windowStartMs: decision.bucket.windowStartMs };
}

function readDbBucket(db: Database, ipHash: string): LoginBucket | null {
  const stmt = db.prepare("SELECT window_start, count FROM login_attempts WHERE ip_hash = ?");
  stmt.bind([ipHash]);
  if (!stmt.step()) {
    stmt.free();
    return null;
  }
  const row = stmt.getAsObject() as { window_start: number; count: number };
  stmt.free();
  return { windowStartMs: Number(row.window_start), count: Number(row.count) };
}

function writeDbBucket(db: Database, ipHash: string, bucket: LoginBucket | null): void {
  db.run("DELETE FROM login_attempts WHERE ip_hash = ?", [ipHash]);
  if (!bucket) return;
  db.run("INSERT INTO login_attempts (ip_hash, window_start, count) VALUES (?, ?, ?)", [
    ipHash,
    bucket.windowStartMs,
    bucket.count,
  ]);
}

function withConfig(decision: LoginWindowDecision): LoginLimitDecision {
  return { configured: true, ...decision };
}

/**
 * Production reads the D1 counter only. KV is not used: concurrent writes to one
 * KV key drop increments, and a per-instance SQLite file would not see them.
 * Local runs use the SQLite row so one machine still shares the limit across reloads.
 */
export async function loginAttemptStatus(db: Database, ip: string, now = Date.now()): Promise<LoginLimitDecision> {
  if (isProductionRuntime()) {
    const peeked = await peekRateLimit({
      scope: "admin-login",
      subject: ip,
      limit: LOGIN_FAILURE_LIMIT,
      windowMs: LOGIN_WINDOW_MS,
      now,
    });
    if (!peeked.configured) return unconfigured(now);
    return withConfig(peeked.decision);
  }
  return withConfig(decideLoginAttempt(readDbBucket(db, hashLoginIp(ip)), now));
}

export async function noteLoginFailure(db: Database, ip: string, now = Date.now()): Promise<LoginLimitDecision> {
  if (isProductionRuntime()) {
    const consumed = await consumeRateLimit({
      scope: "admin-login",
      subject: ip,
      limit: LOGIN_FAILURE_LIMIT,
      windowMs: LOGIN_WINDOW_MS,
      now,
    });
    if (!consumed.configured) return unconfigured(now);
    return withConfig(consumed.decision);
  }
  const ipHash = hashLoginIp(ip);
  const next = nextFailureBucket(readDbBucket(db, ipHash), now);
  writeDbBucket(db, ipHash, next);
  return withConfig(decideLoginAttempt(next, now));
}

export async function noteLoginSuccess(db: Database, ip: string): Promise<void> {
  if (isProductionRuntime()) {
    await resetRateLimit("admin-login", ip);
    return;
  }
  writeDbBucket(db, hashLoginIp(ip), null);
}
