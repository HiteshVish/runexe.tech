import assert from "node:assert/strict";
import { createRequire } from "module";
import { after, describe, it } from "node:test";
import type { SqlJsStatic } from "sql.js";
import {
  DELETE_EXPIRED_RATE_BUCKETS_SQL,
  RATE_BUCKET_RETENTION_MS,
  UPSERT_RATE_BUCKET_SQL,
  consumeRateLimit,
  decideWindow,
  peekRateLimit,
  resetMemoryRateLimitsForTests,
} from "../rate-limit";

const require = createRequire(import.meta.url);

describe("rate limit window", () => {
  it("allows costs inside the limit and blocks the next one", () => {
    let bucket = null as { count: number; windowStartMs: number } | null;
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) {
      const decision = decideWindow(bucket, 1, 3, 60_000, now);
      assert.equal(decision.allowed, true);
      bucket = decision.bucket;
    }
    const blocked = decideWindow(bucket, 1, 3, 60_000, now);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec > 0);
  });

  it("resets the window after it expires", () => {
    const first = decideWindow(null, 5, 5, 1_000, 0);
    const again = decideWindow(first.bucket, 1, 5, 1_000, 1_000);
    assert.equal(again.allowed, true);
    assert.equal(again.bucket.count, 1);
  });
});

describe("shared upsert", () => {
  it("keeps every concurrent increment instead of collapsing to the last write", async () => {
    const initSqlJs = require("sql.js/dist/sql-wasm-inline.js") as (config?: object) => Promise<SqlJsStatic>;
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    db.run(`CREATE TABLE rate_buckets (
      bucket TEXT PRIMARY KEY,
      window_start INTEGER NOT NULL,
      count INTEGER NOT NULL
    )`);
    const now = 5_000;
    const windowMs = 60_000;
    for (let i = 0; i < 10; i++) {
      db.run(UPSERT_RATE_BUCKET_SQL, ["bucket", now, 1, windowMs]);
    }
    const rows = db.exec("SELECT count FROM rate_buckets WHERE bucket = 'bucket'");
    assert.equal(Number(rows[0].values[0][0]), 10);
    db.run(UPSERT_RATE_BUCKET_SQL, ["bucket", now + windowMs, 1, windowMs]);
    const reset = db.exec("SELECT count, window_start FROM rate_buckets WHERE bucket = 'bucket'");
    assert.equal(Number(reset[0].values[0][0]), 1);
    assert.equal(Number(reset[0].values[0][1]), now + windowMs);

    db.run("INSERT INTO rate_buckets (bucket, window_start, count) VALUES ('stale', ?, 9)", [now - RATE_BUCKET_RETENTION_MS - 1]);
    db.run("INSERT INTO rate_buckets (bucket, window_start, count) VALUES ('fresh', ?, 2)", [now]);
    db.run(DELETE_EXPIRED_RATE_BUCKETS_SQL, [RATE_BUCKET_RETENTION_MS, now]);
    const kept = db.exec("SELECT bucket FROM rate_buckets ORDER BY bucket");
    assert.deepEqual(kept[0].values.map((row) => row[0]), ["bucket", "fresh"]);
    db.close();
  });
});

describe("production store", () => {
  const previousVercel = process.env.VERCEL;
  const previousD1 = process.env.CF_D1_DATABASE_ID;
  const previousAccount = process.env.CF_ACCOUNT_ID;
  const previousToken = process.env.CF_API_TOKEN;
  const previousFetch = global.fetch;

  after(() => {
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousD1 === undefined) delete process.env.CF_D1_DATABASE_ID;
    else process.env.CF_D1_DATABASE_ID = previousD1;
    if (previousAccount === undefined) delete process.env.CF_ACCOUNT_ID;
    else process.env.CF_ACCOUNT_ID = previousAccount;
    if (previousToken === undefined) delete process.env.CF_API_TOKEN;
    else process.env.CF_API_TOKEN = previousToken;
    global.fetch = previousFetch;
    resetMemoryRateLimitsForTests();
  });

  it("counts in memory outside production", async () => {
    delete process.env.VERCEL;
    delete process.env.CF_D1_DATABASE_ID;
    resetMemoryRateLimitsForTests();
    const first = await consumeRateLimit({ scope: "unit", subject: "203.0.113.8", limit: 2, windowMs: 60_000 });
    const second = await consumeRateLimit({ scope: "unit", subject: "203.0.113.8", limit: 2, windowMs: 60_000 });
    const third = await consumeRateLimit({ scope: "unit", subject: "203.0.113.8", limit: 2, windowMs: 60_000 });
    assert.equal(first.configured, true);
    assert.equal(second.configured && second.decision.allowed, true);
    assert.equal(third.configured && third.decision.allowed, false);
  });

  it("keeps every parallel memory increment", async () => {
    delete process.env.VERCEL;
    delete process.env.CF_D1_DATABASE_ID;
    resetMemoryRateLimitsForTests();
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        consumeRateLimit({ scope: "parallel", subject: "198.51.100.10", limit: 100, windowMs: 60_000 }),
      ),
    );
    const counts = results.map((result) => (result.configured ? result.decision.bucket.count : 0));
    assert.equal(Math.max(...counts), 20);
    assert.equal(new Set(counts).size, 20);
  });

  it("starts a new window after the previous one expires", async () => {
    delete process.env.VERCEL;
    delete process.env.CF_D1_DATABASE_ID;
    resetMemoryRateLimitsForTests();
    const first = await consumeRateLimit({
      scope: "expiry",
      subject: "198.51.100.11",
      limit: 1,
      windowMs: 1_000,
      now: 0,
    });
    const peek = await peekRateLimit({
      scope: "expiry",
      subject: "198.51.100.11",
      limit: 1,
      windowMs: 1_000,
      now: 1_000,
    });
    const next = await consumeRateLimit({
      scope: "expiry",
      subject: "198.51.100.11",
      limit: 1,
      windowMs: 1_000,
      now: 1_000,
    });
    assert.equal(first.configured && first.decision.bucket.count, 1);
    assert.equal(peek.configured && peek.decision.bucket.count, 0);
    assert.equal(next.configured && next.decision.allowed && next.decision.bucket.count, 1);
  });

  it("counts in memory on Vercel when D1 is not configured", async () => {
    process.env.VERCEL = "1";
    delete process.env.CF_D1_DATABASE_ID;
    delete process.env.CF_ACCOUNT_ID;
    delete process.env.CF_API_TOKEN;
    resetMemoryRateLimitsForTests();
    const result = await consumeRateLimit({ scope: "unit", subject: "203.0.113.9", limit: 10, windowMs: 60_000 });
    assert.equal(result.configured, true);
    assert.equal(result.configured && result.decision.bucket.count, 1);
  });

  it("fails closed when D1 is configured but the query cannot be made", async () => {
    process.env.VERCEL = "1";
    process.env.CF_D1_DATABASE_ID = "rate-limit-test-db";
    process.env.CF_ACCOUNT_ID = "rate-limit-test-account";
    process.env.CF_API_TOKEN = "rate-limit-test-token";
    resetMemoryRateLimitsForTests();
    global.fetch = async () => {
      throw new Error("network down");
    };
    const result = await consumeRateLimit({ scope: "unit", subject: "203.0.113.10", limit: 10, windowMs: 60_000 });
    assert.equal(result.configured, false);
  });
});
