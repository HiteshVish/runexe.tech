import assert from "node:assert/strict";
import test from "node:test";
import { buildBlogImagePrompt } from "@/lib/blog/ai/blog-image-prompt";
import { fluxImageBytes, generateCloudflareFluxImage } from "@/lib/blog/ai/cloudflare-image";

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test("blog image prompt names the topic and asks for a clear 3D explainer", () => {
  const prompt = buildBlogImagePrompt({
    title: "How an API pipeline moves orders",
    category: "Business Automation",
    excerpt: "A small team routes each order through one cloud pipeline.",
    headings: ["Receive the order", "Validate the payload"],
    keywords: ["workflow", "api"],
  });
  assert.match(prompt, /How an API pipeline moves orders/);
  assert.match(prompt, /Business Automation/);
  assert.match(prompt, /Receive the order/);
  assert.match(prompt, /Important concepts:/);
  assert.match(prompt, /isometric/);
  assert.match(prompt, /no text/i);
  assert.match(prompt, /4K/);
  assert.match(prompt, /automation paths/);
  assert.equal(prompt.includes("photoreal human portrait stays"), false);
});

test("a custom scene instruction stays in the prompt", () => {
  const prompt = buildBlogImagePrompt({
    title: "Soft launch",
    customPrompt: "A glass bridge between two workshops",
  });
  assert.match(prompt, /A glass bridge between two workshops/);
});

test("flux image bytes come from the base64 result and reject a short value", () => {
  const bytes = fluxImageBytes({ result: { image: PNG } });
  assert.ok(bytes && bytes.length > 32);
  assert.equal(fluxImageBytes({ result: { image: "aaaa" } }), null);
  assert.equal(fluxImageBytes({ success: false }), null);
});

test("missing Cloudflare image settings fail without printing a secret", async () => {
  const previousAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
  const previousToken = process.env.CLOUDFLARE_API_TOKEN;
  delete process.env.CLOUDFLARE_ACCOUNT_ID;
  delete process.env.CLOUDFLARE_API_TOKEN;
  const lines: string[] = [];
  const original = console.error;
  console.error = (line?: unknown) => {
    lines.push(String(line));
  };
  try {
    await assert.rejects(generateCloudflareFluxImage("a red cube"), /Image generation is not configured/);
    assert.match(lines.join("\n"), /CLOUDFLARE_ACCOUNT_ID/);
    assert.equal(lines.join("\n").includes("Bearer"), false);
  } finally {
    console.error = original;
    if (previousAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = previousAccount;
    if (previousToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = previousToken;
  }
});

test("a Cloudflare error becomes a safe message and the token is not logged", async () => {
  const previousAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
  const previousToken = process.env.CLOUDFLARE_API_TOKEN;
  process.env.CLOUDFLARE_ACCOUNT_ID = "account-id";
  process.env.CLOUDFLARE_API_TOKEN = "token-should-not-appear";
  const lines: string[] = [];
  const originalError = console.error;
  const originalFetch = global.fetch;
  console.error = (line?: unknown) => {
    lines.push(String(line));
  };
  global.fetch = (async () =>
    new Response(JSON.stringify({ success: false, errors: [{ message: "quota" }], result: { image: PNG } }), {
      status: 400,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;
  try {
    await assert.rejects(
      generateCloudflareFluxImage("a red cube"),
      /Image generation is temporarily unavailable/,
    );
    const logged = lines.join("\n");
    assert.equal(logged.includes("token-should-not-appear"), false);
    assert.equal(logged.includes(PNG), false);
    assert.match(logged, /"status":400/);
  } finally {
    console.error = originalError;
    global.fetch = originalFetch;
    if (previousAccount === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = previousAccount;
    if (previousToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = previousToken;
  }
});
