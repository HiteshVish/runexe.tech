import { clientIpFromRequest } from "@/lib/security/client-ip";
import { consumeRateLimit } from "@/lib/security/rate-limit";

/** Matches one client download request. Larger values are clamped. */
export const DOWNLOAD_MAX_BYTES = 15_000_000;
export const DOWNLOAD_TIMEOUT_MS = 12_000;

/** The browser uploads 2 MB chunks. Anything larger is stopped. */
export const UPLOAD_MAX_BYTES = 2_500_000;
export const UPLOAD_TIMEOUT_MS = 12_000;

const WINDOW_MS = 10 * 60 * 1000;

const RULES = {
  download: { requests: 80, bytes: 1_500_000_000 },
  upload: { requests: 800, bytes: 2_000_000_000 },
  ping: { requests: 180, bytes: 0 },
  info: { requests: 30, bytes: 0 },
} as const;

export type SpeedScope = keyof typeof RULES;

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

export function speedTestHeaders(extra?: Record<string, string>): Record<string, string> {
  return { ...NO_STORE, ...extra };
}

export async function enforceSpeedLimit(
  request: Request,
  scope: SpeedScope,
  bytes = 0,
): Promise<Response | null> {
  const rule = RULES[scope];
  const subject = clientIpFromRequest(request);
  const count = await consumeRateLimit({
    scope: `speed-${scope}-count`,
    subject,
    limit: rule.requests,
    windowMs: WINDOW_MS,
  });
  if (!count.configured) {
    return Response.json(
      { error: "Speed test is temporarily unavailable." },
      { status: 503, headers: speedTestHeaders() },
    );
  }
  if (!count.decision.allowed) {
    return Response.json(
      { error: "Too many speed test requests. Try again later.", retryAfterSec: count.decision.retryAfterSec, receivedBytes: 0 },
      { status: 429, headers: speedTestHeaders({ "Retry-After": String(count.decision.retryAfterSec) }) },
    );
  }
  if (rule.bytes > 0 && bytes > 0) {
    const budget = await consumeRateLimit({
      scope: `speed-${scope}-bytes`,
      subject,
      limit: rule.bytes,
      windowMs: WINDOW_MS,
      cost: bytes,
    });
    if (!budget.configured) {
      return Response.json(
        { error: "Speed test is temporarily unavailable." },
        { status: 503, headers: speedTestHeaders() },
      );
    }
    if (!budget.decision.allowed) {
      return Response.json(
        { error: "Speed test bandwidth limit reached. Try again later.", retryAfterSec: budget.decision.retryAfterSec, receivedBytes: 0 },
        { status: 429, headers: speedTestHeaders({ "Retry-After": String(budget.decision.retryAfterSec) }) },
      );
    }
  }
  return null;
}
