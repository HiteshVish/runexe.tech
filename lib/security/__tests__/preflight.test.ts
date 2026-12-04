import assert from "node:assert/strict";
import test from "node:test";
import { CONTENT_SECURITY_POLICY } from "@/lib/security/csp";
import { productionPreflight, type PreflightInput } from "@/lib/security/preflight";

function ready(overrides: Partial<PreflightInput> = {}): PreflightInput {
  return {
    env: {
      BLOG_ADMIN_SECRET: "a".repeat(32),
      CF_ACCOUNT_ID: "account",
      CF_API_TOKEN: "token",
      CF_D1_DATABASE_ID: "rate-db",
      CF_BLOG_D1_DATABASE_ID: "blog-db",
      TESTMAIL_APIKEY: "key",
      TESTMAIL_NAMESPACE: "ns",
      TEMPMAIL_INBOX_SECRET: "b".repeat(32),
    },
    nodeVersion: "24.23.0",
    enginesNode: "24.x",
    nvmrc: "24\n",
    publicDangerousFiles: [],
    legacyOutsidePublic: true,
    scripts: { backup: true, restore: true, seed: true },
    ...overrides,
  };
}

test("preflight passes only when production requirements are present", () => {
  assert.deepEqual(productionPreflight(ready()), []);
});

test("preflight rejects missing configuration, matching databases, e2e mode, and the wrong Node version", () => {
  const missing = productionPreflight(ready({ env: {} }));
  assert.ok(missing.some((issue) => issue.check === "CF_BLOG_D1_DATABASE_ID" && issue.detail === "missing"));
  assert.ok(missing.every((issue) => !issue.detail.includes("token") && !issue.detail.includes("account")));

  const same = productionPreflight(
    ready({
      env: {
        ...ready().env,
        CF_D1_DATABASE_ID: "same-db",
        CF_BLOG_D1_DATABASE_ID: "same-db",
        RUNEXE_E2E: "1",
      },
    }),
  );
  assert.ok(same.some((issue) => issue.detail === "matches CF_D1_DATABASE_ID"));
  assert.ok(same.some((issue) => issue.check === "RUNEXE_E2E"));
  assert.ok(!JSON.stringify(same).includes("same-db"));

  const node = productionPreflight(ready({ nodeVersion: "18.20.8", enginesNode: "18.x", nvmrc: "18" }));
  assert.ok(node.some((issue) => issue.check === "node"));
  assert.ok(node.some((issue) => issue.check === ".nvmrc"));
});

test("preflight rejects a short secret and a public database file without printing the secret", () => {
  const issues = productionPreflight(
    ready({
      env: { ...ready().env, BLOG_ADMIN_SECRET: "s3cret-value" },
      publicDangerousFiles: ["legacy/index.php"],
      scripts: { backup: false, restore: true, seed: true },
    }),
  );
  assert.ok(issues.some((issue) => issue.check === "BLOG_ADMIN_SECRET" && issue.detail === "shorter than 32 characters"));
  assert.ok(issues.some((issue) => issue.check === "public/legacy/index.php"));
  assert.ok(issues.some((issue) => issue.check === "scripts/backup-blog.ts"));
  assert.equal(JSON.stringify(issues).includes("s3cret-value"), false);
});

test("content security policy stays on this origin", () => {
  assert.match(CONTENT_SECURITY_POLICY, /default-src 'self'/);
  assert.match(CONTENT_SECURITY_POLICY, /worker-src 'self' blob:/);
  assert.match(CONTENT_SECURITY_POLICY, /img-src 'self' data: blob:/);
  assert.equal(CONTENT_SECURITY_POLICY.includes("unsafe-eval"), false);
  assert.equal(CONTENT_SECURITY_POLICY.includes("https:"), false);
  assert.equal(CONTENT_SECURITY_POLICY.includes("*"), false);
  assert.equal(CONTENT_SECURITY_POLICY.toLowerCase().includes("three"), false);
});
