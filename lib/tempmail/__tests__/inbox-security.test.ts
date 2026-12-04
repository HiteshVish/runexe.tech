import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resetMemoryRateLimitsForTests } from "../../security/rate-limit";
import {
  inboxSecret,
  isInboxTag,
  newInboxTag,
  openInboxCookie,
  safeTestmailDownloadUrl,
  sealInboxCookie,
} from "../inbox-access";
import { sanitizeEmailHtml } from "../sanitize-email-html";

const SECRET = "tempmail-test-secret-32-characters-min";

describe("inbox cookie", () => {
  it("binds a 128-bit tag and rejects a different tag, a bad signature, and expiry", () => {
    process.env.TEMPMAIL_INBOX_SECRET = SECRET;
    const tag = newInboxTag();
    assert.equal(isInboxTag(tag), true);
    assert.equal(tag.length, 32);
    const token = sealInboxCookie(tag, 1_000_000);
    assert.ok(token);
    assert.equal(openInboxCookie(token, 1_000_000)?.tag, tag);
    const flipped = `${token!.slice(0, -1)}${token!.endsWith("a") ? "b" : "a"}`;
    assert.equal(openInboxCookie(flipped, 1_000_000), null);
    assert.equal(openInboxCookie(token, 1_000_000 + 3 * 60 * 60 * 1000), null);
    assert.equal(inboxSecret(), SECRET);
  });

  it("drops non-provider download URLs", () => {
    assert.equal(safeTestmailDownloadUrl("javascript:alert(1)"), null);
    assert.equal(safeTestmailDownloadUrl("https://evil.example/mail"), null);
    assert.equal(
      safeTestmailDownloadUrl("https://api.testmail.app/download/abc"),
      "https://api.testmail.app/download/abc",
    );
  });
});

describe("email html", () => {
  it("removes scripts and javascript urls and keeps ordinary formatting", () => {
    const clean = sanitizeEmailHtml(
      `<p>Hello</p><script>alert(1)</script><a href="javascript:alert(1)">x</a><img src="https://cdn.example/a.png" alt="a"><img src="data:image/svg+xml,bad">`,
    );
    assert.match(clean, /Hello/);
    assert.equal(clean.includes("<script"), false);
    assert.equal(clean.includes("javascript:"), false);
    assert.equal(clean.includes("data:image"), false);
    assert.match(clean, /https:\/\/cdn\.example\/a\.png/);
  });
});

describe("tempmail route", () => {
  it("sets an inbox cookie, hides other tags, and does not send wildcard CORS", async () => {
    process.env.TEMPMAIL_INBOX_SECRET = SECRET;
    process.env.TESTMAIL_APIKEY = "test-key";
    process.env.TESTMAIL_NAMESPACE = "example";
    delete process.env.VERCEL;
    delete process.env.CF_D1_DATABASE_ID;
    resetMemoryRateLimitsForTests();

    const { POST } = await import("../../../app/api/tempmail/route");
    const generated = await POST(new Request("http://localhost:3000/api/tempmail?action=generate", { method: "POST" }));
    assert.equal(generated.status, 200);
    assert.equal(generated.headers.get("access-control-allow-origin"), null);
    const body = await generated.json();
    assert.equal(isInboxTag(body.tag), true);
    const cookie = generated.headers.get("set-cookie") ?? "";
    assert.match(cookie, /tempmail_inbox=/);
    assert.match(cookie, /HttpOnly/i);

    const missing = await POST(new Request(`http://localhost:3000/api/tempmail?action=inbox&tag=${body.tag}`));
    assert.equal(missing.status, 404);

    const token = cookie.match(/tempmail_inbox=([^;]+)/)?.[1] ?? "";
    const foreign = await POST(new Request("http://localhost:3000/api/tempmail?action=inbox&tag=" + "ab".repeat(16), {
      headers: { cookie: `tempmail_inbox=${token}` },
    }));
    assert.equal(foreign.status, 404);
  });
});
