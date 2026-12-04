import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { after, describe, it } from "node:test";
import { REMOVED_BOOTSTRAP_EMAIL } from "../admin-policy";
import { decideLoginAttempt, LOGIN_FAILURE_LIMIT } from "../login-rate-limit";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "runexe-admin-"));
const secret = "phase1-test-secret-32-characters-minimum";

const EMAIL = "editor@example.com";
const PASSWORD = "correct-horse-battery-staple";

after(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

function request(url: string, method: string, body?: unknown, extra?: { cookie?: string; origin?: string; ip?: string }) {
  const headers = new Headers({
    origin: extra?.origin ?? "http://localhost:3000",
    host: "localhost:3000",
    "content-type": "application/json",
  });
  if (extra?.cookie) headers.set("cookie", `blog_admin_session=${extra.cookie}`);
  if (extra?.ip) headers.set("x-real-ip", extra.ip);
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function cookieValue(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  const match = raw.match(/blog_admin_session=([^;]+)/);
  return match?.[1] ?? "";
}

describe("login bucket", () => {
  it("blocks once the shared count reaches the limit", () => {
    let bucket: { count: number; windowStartMs: number } | null = null;
    const now = 1_000_000;
    for (let i = 0; i < LOGIN_FAILURE_LIMIT; i++) {
      const decision = decideLoginAttempt(bucket, now);
      assert.equal(decision.allowed, true);
      bucket = { count: decision.bucket.count + 1, windowStartMs: decision.bucket.windowStartMs };
    }
    const blocked = decideLoginAttempt(bucket, now);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec > 0);
  });
});

describe("admin session and login", () => {
  it("covers login, rejected bootstrap password, bad cookies, missing secret, and rate limit", async () => {
    const { resetBlogDbCache, getBlogDb, persistDbAndSync } = await import("../db");
    const { findAdminUserByEmail, insertAdminUser } = await import("../admin-users");
    const { createSessionToken, sessionCookieOptions, verifySessionToken } = await import("../admin-auth");
    const { POST } = await import("../../../app/api/admin/login/route");
    const { GET } = await import("../../../app/api/admin/posts/route");

    const previousDataDir = process.env.BLOG_DATA_DIR;
    const previousSecret = process.env.BLOG_ADMIN_SECRET;
    const previousEmail = process.env.BLOG_ADMIN_EMAIL;
    const previousPassword = process.env.BLOG_ADMIN_PASSWORD;
    process.env.BLOG_DATA_DIR = tmp;
    process.env.BLOG_ADMIN_SECRET = secret;
    delete process.env.BLOG_ADMIN_EMAIL;
    delete process.env.BLOG_ADMIN_PASSWORD;
    delete process.env.VERCEL;
    delete process.env.AWS_LAMBDA_FUNCTION_NAME;
    resetBlogDbCache();
    try {
    await runAdminChecks();
    } finally {
      if (previousDataDir === undefined) delete process.env.BLOG_DATA_DIR;
      else process.env.BLOG_DATA_DIR = previousDataDir;
      if (previousSecret === undefined) delete process.env.BLOG_ADMIN_SECRET;
      else process.env.BLOG_ADMIN_SECRET = previousSecret;
      if (previousEmail === undefined) delete process.env.BLOG_ADMIN_EMAIL;
      else process.env.BLOG_ADMIN_EMAIL = previousEmail;
      if (previousPassword === undefined) delete process.env.BLOG_ADMIN_PASSWORD;
      else process.env.BLOG_ADMIN_PASSWORD = previousPassword;
      resetBlogDbCache();
    }

    async function runAdminChecks() {
    const db = await getBlogDb();
    const bootstrap = findAdminUserByEmail(db, REMOVED_BOOTSTRAP_EMAIL);
    assert.ok(bootstrap, "bundled database should still contain the old admin row");
    assert.equal(bootstrap.disabled, true);

    const rejected = await POST(
      request("http://localhost:3000/api/admin/login", "POST", {
        email: REMOVED_BOOTSTRAP_EMAIL,
        password: REMOVED_BOOTSTRAP_EMAIL,
      }),
    );
    assert.equal(rejected.status, 401);

    insertAdminUser(db, { email: EMAIL, password: PASSWORD, name: "Editor" });
    await persistDbAndSync(db);

    const ok = await POST(request("http://localhost:3000/api/admin/login", "POST", { email: EMAIL, password: PASSWORD }));
    assert.equal(ok.status, 200);
    const token = cookieValue(ok);
    assert.ok(token);
    const setCookie = ok.headers.get("set-cookie") ?? "";
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    assert.equal(sessionCookieOptions().secure, true);
    process.env.NODE_ENV = previousNodeEnv;

    const badPassword = await POST(
      request("http://localhost:3000/api/admin/login", "POST", { email: EMAIL, password: "not-the-password" }),
    );
    assert.equal(badPassword.status, 401);

    const missing = await GET(request("http://localhost:3000/api/admin/posts", "GET"));
    assert.equal(missing.status, 401);

    const flipped = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    const modified = await GET(request("http://localhost:3000/api/admin/posts", "GET", undefined, { cookie: flipped }));
    assert.equal(modified.status, 401);

    const expiredToken = createSessionToken(EMAIL, -30);
    assert.ok(expiredToken);
    assert.equal(verifySessionToken(expiredToken), null);
    const expired = await GET(
      request("http://localhost:3000/api/admin/posts", "GET", undefined, { cookie: expiredToken }),
    );
    assert.equal(expired.status, 401);

    const foreign = await POST(
      request("http://localhost:3000/api/admin/login", "POST", { email: EMAIL, password: PASSWORD }, {
        origin: "https://evil.example",
      }),
    );
    assert.equal(foreign.status, 403);

    const savedSecret = process.env.BLOG_ADMIN_SECRET;
    delete process.env.BLOG_ADMIN_SECRET;
    const unconfigured = await POST(
      request("http://localhost:3000/api/admin/login", "POST", { email: EMAIL, password: PASSWORD }),
    );
    assert.equal(unconfigured.status, 503);
    process.env.BLOG_ADMIN_SECRET = savedSecret;

    const ip = "203.0.113.10";
    for (let i = 0; i < LOGIN_FAILURE_LIMIT; i++) {
      const attempt = await POST(
        request("http://localhost:3000/api/admin/login", "POST", { email: EMAIL, password: "wrong-password" }, { ip }),
      );
      assert.equal(attempt.status, 401);
    }
    resetBlogDbCache();
    const limited = await POST(
      request("http://localhost:3000/api/admin/login", "POST", { email: EMAIL, password: PASSWORD }, { ip }),
    );
    assert.equal(limited.status, 429);

    const live = await getBlogDb();
    live.run("UPDATE admin_users SET disabled = 1 WHERE email = ?", [EMAIL]);
    await persistDbAndSync(live);
    const disabledToken = createSessionToken(EMAIL);
    assert.ok(disabledToken);
    const forbidden = await GET(
      request("http://localhost:3000/api/admin/posts", "GET", undefined, { cookie: disabledToken }),
    );
    assert.equal(forbidden.status, 403);
    }
  });
});
