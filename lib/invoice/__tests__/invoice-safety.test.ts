import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildInvoice } from "../invoice-build";
import { parseFormData } from "../form-data";
import { MAX_INVOICE_BODY_BYTES, escapeHtml } from "../request-guard";
import { resetMemoryRateLimitsForTests } from "../../security/rate-limit";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

describe("invoice form fields", () => {
  it("keeps line-item price and description from bracketed field names", () => {
    const form = new FormData();
    form.set("seller[name]", "Harbour Lane Trading Ltd");
    form.set("items[0][description]", "Brand identity design");
    form.set("items[0][qty]", "1");
    form.set("items[0][price]", "18000");
    form.set("items[1][description]", "Content updates");
    form.set("items[1][qty]", "6");
    form.set("items[1][price]", "650");
    const { post } = parseFormData(form);
    const seller = post.seller as { name?: string };
    const items = post.items as { description?: string; price?: string }[];
    assert.equal(seller.name, "Harbour Lane Trading Ltd");
    assert.equal(items[0].description, "Brand identity design");
    assert.equal(items[0].price, "18000");
    assert.equal(items[1].price, "650");
  });
});

describe("invoice images", () => {
  it("re-encodes a PNG and ignores a remote URL submitted beside the file", async () => {
    const { data, errors } = await buildInvoice(
      {
        mode: "no_tax",
        template: "classic",
        currency: "HKD",
        invoice_number: "INV-001",
        invoice_date: "2026-01-01",
        seller: { name: "Seller Co", country: "Hong Kong" },
        buyer: { name: "Buyer Co", country: "Hong Kong" },
        items: [{ description: "Service", qty: "1", price: "100" }],
        logo_data: "https://evil.example/logo.png",
      },
      {
        logo: {
          data: PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.byteLength),
          size: PNG.byteLength,
          type: "image/png",
          name: "logo.png",
        },
      },
    );
    assert.equal(errors.length, 0);
    assert.ok(data.logo?.startsWith("data:image/png;base64,"));
    assert.equal(data.logo?.includes("evil.example"), false);
  });

  it("rejects a remote image URL with no file", async () => {
    const { data } = await buildInvoice({
      mode: "no_tax",
      invoice_number: "INV-001",
      invoice_date: "2026-01-01",
      seller: { name: "Seller Co" },
      buyer: { name: "Buyer Co" },
      items: [{ description: "Service", qty: "1", price: "100" }],
      logo_data: "https://evil.example/logo.png",
    });
    assert.equal(data.logo, null);
  });
});

describe("invoice request limits", () => {
  it("stays under the default Vercel body limit and still fits both images", () => {
    assert.ok(MAX_INVOICE_BODY_BYTES < 4.5 * 1024 * 1024);
    assert.ok(MAX_INVOICE_BODY_BYTES >= 2 * 2 * 1024 * 1024);
  });

  it("escapes error html and rejects an oversized upload", async () => {
    assert.equal(escapeHtml(`<script>alert("x")</script>`).includes("<script"), false);

    delete process.env.VERCEL;
    delete process.env.CF_D1_DATABASE_ID;
    resetMemoryRateLimitsForTests();
    const { POST } = await import("../../../app/api/invoice/pdf/route");
    const res = await POST(new Request("http://localhost:3000/api/invoice/pdf", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "content-length": "99999999" },
      body: "mode=no_tax",
    }));
    assert.equal(res.status, 413);
  });
});
