import chromium from "@sparticuz/chromium-min";
import puppeteer from "puppeteer-core";
import { buildInvoice, invoiceFilename, parseInvoiceFormData, renderInvoice } from "@/lib/invoice";
import type { InvoiceData } from "@/lib/invoice";
import { enforceInvoiceLimit, escapeHtml, readLimitedBody, requestWithBody } from "@/lib/invoice/request-guard";

export const runtime = "nodejs";
export const maxDuration = 60;

const PAGE_MARGIN_MM = { top: 14, right: 14, bottom: 18, left: 14 };

function fullPrintHtml(inv: InvoiceData): string {
  const rendered = renderInvoice(inv);
  const m = PAGE_MARGIN_MM;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${rendered.css}
@page { size: A4; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; }
html, body { margin: 0; padding: 0; background: #fff; }
</style></head><body>${rendered.body}</body></html>`;
}

function wantsJsonResponse(request: Request): boolean {
  const accept = request.headers.get("accept") || "";
  return accept.includes("application/json");
}

const CHROMIUM_PACK_VERSION = "158.0.0";

/** Local Chrome is a normal desktop binary. These flags belong only to the serverless shell. */
const LOCAL_CHROME_BLOCKED_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-web-security",
  "--allow-running-insecure-content",
  "--headless",
];

function chromiumPackUrl(): string {
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  return `https://github.com/Sparticuz/chromium/releases/download/v${CHROMIUM_PACK_VERSION}/chromium-v${CHROMIUM_PACK_VERSION}-pack.${arch}.tar`;
}

function localChromeArgs(): string[] {
  return chromium.args.filter(
    (arg) => !LOCAL_CHROME_BLOCKED_ARGS.some((blocked) => arg === blocked || arg.startsWith(`${blocked}=`) || arg.startsWith(`${blocked}'`)),
  );
}

async function launchBrowser() {
  try {
    const executablePath = await chromium.executablePath(chromiumPackUrl());
    return await puppeteer.launch({
      args: chromium.args,
      executablePath,
      headless: "shell",
    });
  } catch (primary) {
    const local =
      process.env.CHROME_PATH ||
      process.env.PUPPETEER_EXECUTABLE_PATH ||
      (process.platform === "linux" ? "/usr/bin/google-chrome" : undefined);
    if (!local) throw primary;
    return puppeteer.launch({
      args: localChromeArgs(),
      executablePath: local,
      headless: true,
    });
  }
}

const PDF_RENDER_TIMEOUT_MS = 20_000;

export async function POST(request: Request) {
  const limited = await enforceInvoiceLimit(request, "pdf");
  if (limited) return limited;

  const body = await readLimitedBody(request);
  if (!body) {
    return Response.json({ ok: false, errors: ["Invoice upload is too large."] }, { status: 413 });
  }
  const { post, files } = await parseInvoiceFormData(requestWithBody(request, body));
  const { data: invoice, errors, issues } = await buildInvoice(post, files);

  if (errors.length > 0) {
    if (wantsJsonResponse(request)) {
      return Response.json({ ok: false, errors, issues }, { status: 422, headers: { "Cache-Control": "no-store" } });
    }
    return new Response(
      `<!DOCTYPE html><html><body><h1>Please fix these details</h1><ul>${errors.map((err) => `<li>${escapeHtml(err)}</li>`).join("")}</ul><a href="/tools/invoice">Back</a></body></html>`,
      { status: 422, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
    );
  }

  const html = fullPrintHtml(invoice);
  const filename = invoiceFilename(invoice);

  let browser;
  try {
    browser = await launchBrowser();

    const page = await browser.newPage();
    page.setDefaultTimeout(PDF_RENDER_TIMEOUT_MS);
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const url = req.url();
      if (url.startsWith("data:") || url === "about:blank") req.continue();
      else req.abort();
    });
    const pdf = await Promise.race([
      (async () => {
        await page.setContent(html, { waitUntil: "domcontentloaded", timeout: PDF_RENDER_TIMEOUT_MS });
        return page.pdf({
          format: "A4",
          printBackground: true,
          margin: {
            top: `${PAGE_MARGIN_MM.top}mm`,
            right: `${PAGE_MARGIN_MM.right}mm`,
            bottom: `${PAGE_MARGIN_MM.bottom}mm`,
            left: `${PAGE_MARGIN_MM.left}mm`,
          },
        });
      })(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("pdf-timeout")), PDF_RENDER_TIMEOUT_MS);
      }),
    ]);

    const pdfBytes = Buffer.from(pdf);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(pdfBytes);
        controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (ex) {
    console.error("Invoice PDF generation failed:", ex);
    if (wantsJsonResponse(request)) {
      return Response.json(
        { ok: false, errors: ["The PDF could not be generated. Please try again."] },
        { status: 500 },
      );
    }
    return new Response("The PDF could not be generated.", { status: 500 });
  } finally {
    await browser?.close();
  }
}
