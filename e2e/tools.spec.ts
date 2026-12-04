import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { onePagePdf, PNG_1X1, quietMotion, twoPagePdf } from "./helpers";

test.beforeEach(async ({ page }) => {
  await quietMotion(page);
});

test("invoice sample preview and PDF download", async ({ page }) => {
  test.info().annotations.push({ type: "integration", description: "Local invoice preview and Chromium PDF. No external lookup is required for the sample." });
  await page.addInitScript(() => {
    Object.defineProperty(window, "showSaveFilePicker", { configurable: true, value: undefined });
  });
  await page.goto("/tools/invoice");
  await page.locator("#sampleBtn").click();
  await expect(page.getByRole("textbox", { name: "Description" }).first()).toHaveValue(/Brand identity/, { timeout: 20_000 });
  await expect(page.locator("#tGrand")).toHaveText("HK$34,010.00", { timeout: 30_000 });
  const pdfResponse = page.waitForResponse((response) => response.url().includes("/api/invoice/pdf") && response.request().method() === "POST");
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#downloadBtn").click();
  const response = await pdfResponse;
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"] ?? "").toContain("application/pdf");
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
});

test("temporary email uses the mocked inbox and rejects another tag", async ({ page, request }) => {
  test.info().annotations.push({ type: "mock", description: "RUNEXE_E2E returns a fixture message and does not call Testmail." });
  await page.goto("/tools/tempmail");
  const inboxResponse = page.waitForResponse(
    (response) => response.url().includes("/api/tempmail") && response.url().includes("action=inbox"),
  );
  await page.locator("#genBtn").click();
  await expect(page.locator("#emailVal")).not.toHaveValue("", { timeout: 15_000 });
  const email = await page.locator("#emailVal").inputValue();
  const tag = email.slice(email.indexOf(".") + 1, email.indexOf("@"));
  const inbox = await inboxResponse;
  expect(inbox.status()).toBe(200);
  const payload = (await inbox.json()) as { emails?: { subject?: string }[] };
  expect(payload.emails?.[0]?.subject).toBe(`Fixture for ${tag}`);
  await page.getByRole("button", { name: `Fixture for ${tag}` }).click();
  await expect(page.locator("#previewContent").getByText("Mocked inbox message.")).toBeVisible();

  const isolated = await request.get(`/api/tempmail?action=inbox&tag=${encodeURIComponent(tag)}`);
  expect(isolated.status()).toBe(404);
});

test("JSON formatter accepts valid JSON and reports invalid JSON", async ({ page }) => {
  await page.goto("/tools/json-formatter");
  await page.getByLabel("JSON input").fill('{"ok":true}');
  await page.getByRole("button", { name: "Format" }).click();
  await expect(page.locator("#st")).toHaveText("Formatted.");
  await expect(page.getByLabel("JSON input")).toHaveValue('{\n  "ok": true\n}');

  await page.getByLabel("JSON input").fill("{");
  await page.getByRole("button", { name: "Format" }).click();
  await expect(page.locator("#st")).toHaveClass(/err/);
});

test("Base64 encodes and decodes text", async ({ page }) => {
  await page.goto("/tools/base64");
  await page.getByLabel("Text to encode").fill("Hello");
  await expect(page.getByLabel("Output")).toHaveValue("SGVsbG8=");
  await page.getByRole("button", { name: "Decode" }).click();
  await page.getByLabel("Base64 to decode").fill("SGVsbG8=");
  await expect(page.getByLabel("Output")).toHaveValue("Hello");
});

test("JWT decoder reads a sample and rejects a bad token", async ({ page }) => {
  await page.goto("/tools/jwt-decoder");
  await page.getByRole("button", { name: "Load sample" }).click();
  await expect(page.getByText("Ada Lovelace", { exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "JWT" }).fill("not-a-token");
  await expect(page.getByText(/three parts/i)).toBeVisible();
});

test("UUID generator returns the requested quantity of version 4 ids", async ({ page }) => {
  await page.goto("/tools/uuid-generator");
  await page.getByLabel("How many").fill("3");
  await page.getByRole("button", { name: "Generate" }).click();
  const lines = (await page.locator("textarea").inputValue()).trim().split("\n");
  expect(lines).toHaveLength(3);
  for (const line of lines) {
    expect(line).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  }
});

test("hash generator matches a known SHA-256", async ({ page }) => {
  const expected = createHash("sha256").update("abc").digest("hex");
  await page.goto("/tools/hash-generator");
  await page.getByLabel("Text to hash").fill("abc");
  await expect(page.getByText(expected)).toBeVisible();
});

test("image compressor produces a downloadable result", async ({ page }) => {
  await page.goto("/tools/image-compressor");
  await page.locator('input[type="file"]').setInputFiles({
    name: "dot.png",
    mimeType: "image/png",
    buffer: PNG_1X1,
  });
  await expect(page.getByRole("button", { name: "Download selected" })).toBeVisible({ timeout: 30_000 });
});

test("QR generator draws a code and downloads a PNG", async ({ page }) => {
  await page.goto("/tools/qr-code-generator");
  await page.getByPlaceholder("https://runexe.tech").fill("https://runexe.tech/tools");
  await expect(page.getByLabel("QR code preview")).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PNG" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.png$/i);
});

test("password generator honors length and the selected categories", async ({ page }) => {
  await page.goto("/tools/password-generator");
  await page.getByRole("spinbutton").fill("20");
  await page.getByRole("checkbox", { name: /Uppercase/ }).uncheck();
  await page.getByRole("checkbox", { name: /Lowercase/ }).uncheck();
  await page.getByRole("checkbox", { name: /Symbols/ }).uncheck();
  await expect(page.getByLabel("Generated password")).toHaveText(/^\d{20}$/);
});

test("word counter reports words, characters, and reading time", async ({ page }) => {
  await page.goto("/tools/word-counter");
  await page.locator(".wc-textarea").fill("one two three four");
  const words = page.locator("li", { has: page.locator(".wc-stat-label", { hasText: "Words" }) });
  await expect(words).toContainText("4");
  await expect(page.getByText("Characters (with spaces)18")).toBeVisible();
  await expect(page.getByText(/min/).first()).toBeVisible();
});

test("PDF Studio merges, rotates, splits, and offers a signature pad", async ({ page }) => {
  const first = await onePagePdf("Alpha");
  const second = await onePagePdf("Beta");
  const splitSource = await twoPagePdf("Alpha", "Beta");

  async function openPdfs(path: string, files: { name: string; mimeType: string; buffer: Buffer }[]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Select PDF files" })).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(files);
  }

  await openPdfs("/tools/merge-pdf", [
    { name: "a.pdf", mimeType: "application/pdf", buffer: first },
    { name: "b.pdf", mimeType: "application/pdf", buffer: second },
  ]);
  await expect(page.getByRole("button", { name: "Rotate" })).toBeVisible({ timeout: 40_000 });

  await openPdfs("/tools/rotate-pdf", [{ name: "a.pdf", mimeType: "application/pdf", buffer: first }]);
  await page.getByRole("button", { name: "Rotate" }).click({ timeout: 40_000 });

  await openPdfs("/tools/split-pdf", [{ name: "a.pdf", mimeType: "application/pdf", buffer: splitSource }]);
  const splitDownload = page.waitForEvent("download", { timeout: 40_000 });
  await page.getByRole("button", { name: "Split every page (ZIP)" }).click({ timeout: 40_000 });
  expect((await splitDownload).suggestedFilename()).toMatch(/\.zip$/i);

  await openPdfs("/tools/sign-pdf", [{ name: "a.pdf", mimeType: "application/pdf", buffer: first }]);
  await expect(page.getByLabel(/Signature drawing pad/)).toBeVisible({ timeout: 40_000 });
});

test("speed test reports a mocked result and a real ping, and shows a failed run", async ({ page, request }) => {
  test.info().annotations.push({
    type: "mock",
    description: "Download and upload are intercepted in the browser. Ping is a real local request.",
  });
  const ping = await request.get("/api/speed-test/ping");
  expect(ping.status()).toBe(200);
  const body = (await ping.json()) as { t?: number };
  expect(typeof body.t).toBe("number");

  await page.route("**/api/speed-test/download**", (route) => route.fulfill({ status: 200, body: "x".repeat(256_000) }));
  await page.route("**/api/speed-test/upload**", (route) => route.fulfill({ status: 200, body: "ok" }));
  await page.goto("/tools/speed-test");
  await expect(page.getByText(/download/i).first()).toBeVisible({ timeout: 30_000 });

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.route("**/api/speed-test/**", (route) => route.abort("failed"));
  await page.goto("/tools/speed-test");
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });
});
