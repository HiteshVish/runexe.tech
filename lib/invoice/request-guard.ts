import { clientIpFromRequest } from "@/lib/security/client-ip";
import { consumeRateLimit } from "@/lib/security/rate-limit";

/**
 * Logo and signature are 2 MB each, plus the form fields.
 * Vercel rejects request bodies above 4.5 MB before the function runs.
 * 4,400,000 bytes stays under that limit and still fits both images.
 */
export const MAX_INVOICE_BODY_BYTES = 4_400_000;
const READ_TIMEOUT_MS = 15_000;
const WINDOW_MS = 10 * 60 * 1000;

const LIMITS = {
  pdf: 8,
  preview: 40,
  lookup: 30,
} as const;

export type InvoiceLimitScope = keyof typeof LIMITS;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function enforceInvoiceLimit(request: Request, scope: InvoiceLimitScope): Promise<Response | null> {
  const result = await consumeRateLimit({
    scope: `invoice-${scope}`,
    subject: clientIpFromRequest(request),
    limit: LIMITS[scope],
    windowMs: WINDOW_MS,
  });
  if (!result.configured) {
    return Response.json({ ok: false, errors: ["Invoice tools are temporarily unavailable."] }, { status: 503 });
  }
  if (!result.decision.allowed) {
    return Response.json(
      { ok: false, errors: ["Too many invoice requests. Try again later."], retryAfterSec: result.decision.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(result.decision.retryAfterSec) } },
    );
  }
  return null;
}

/** Reads the body only up to the cap. Null means the request is too large or too slow. */
export async function readLimitedBody(request: Request, maxBytes = MAX_INVOICE_BODY_BYTES): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get("content-length") || "");
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let total = 0;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    reader.cancel().catch(() => undefined);
  }, READ_TIMEOUT_MS);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes || timedOut) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
  if (timedOut) return null;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export function requestWithBody(request: Request, body: Uint8Array): Request {
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: Buffer.from(body),
  });
}
