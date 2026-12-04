import assert from "node:assert/strict";
import test from "node:test";
import { e2eMocksEnabled } from "@/lib/e2e/mode";
import { redactSecrets, safePath } from "@/lib/log/redact";

test("redactSecrets removes keys, bearer tokens, and JWTs", () => {
  const input = "Bearer abc.def token=secret AIzaSyabcdefghijklmnopqrstuvwxyz eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0";
  const out = redactSecrets(input);
  assert.equal(out.includes("secret"), false);
  assert.equal(out.includes("AIza"), false);
  assert.equal(out.includes("eyJ"), false);
  assert.match(out, /Bearer \[REDACTED\]/);
});

test("safePath drops query strings", () => {
  assert.equal(safePath("/tools/invoice?token=abc"), "/tools/invoice");
});

test("e2e mocks stay off on Vercel", () => {
  const previousE2e = process.env.RUNEXE_E2E;
  const previousVercel = process.env.VERCEL;
  process.env.RUNEXE_E2E = "1";
  process.env.VERCEL = "1";
  assert.equal(e2eMocksEnabled(), false);
  delete process.env.VERCEL;
  assert.equal(e2eMocksEnabled(), true);
  if (previousE2e === undefined) delete process.env.RUNEXE_E2E;
  else process.env.RUNEXE_E2E = previousE2e;
  if (previousVercel === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = previousVercel;
});
