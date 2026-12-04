import { NextResponse } from "next/server";
import { clientIpFromRequest } from "@/lib/security/client-ip";
import { consumeRateLimit } from "@/lib/security/rate-limit";
import {
  INBOX_COOKIE,
  inboxCookieOptions,
  inboxSecret,
  isInboxTag,
  newInboxTag,
  openInboxCookie,
  safeTestmailDownloadUrl,
  sealInboxCookie,
} from "@/lib/tempmail/inbox-access";
import { plainEmailText, sanitizeEmailHtml } from "@/lib/tempmail/sanitize-email-html";
import { resolveTestmailApiKey, resolveTestmailNamespace, testmailConfigError } from "@/lib/tempmail/testmail-config";
import { e2eMocksEnabled } from "@/lib/e2e/mode";

const LIMITS = {
  generate: { limit: 10, windowMs: 60 * 60 * 1000 },
  inbox: { limit: 40, windowMs: 60 * 1000 },
  unknown: { limit: 30, windowMs: 60 * 1000 },
} as const;

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return NextResponse.json(data, { status, headers: extraHeaders });
}

async function testmailGet(params: Record<string, string | number>, timeout = 20000) {
  const url = "https://api.testmail.app/api/json?" + new URLSearchParams(params as Record<string, string>).toString();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    const body = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(body) as Record<string, unknown>;
    } catch {
      data = {};
    }
    return { ok: true as const, status: res.status, data };
  } catch {
    return { ok: false as const, status: 0 };
  } finally {
    clearTimeout(t);
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

function readCookie(request: Request, name: string): string | undefined {
  const withCookies = request as Request & { cookies?: { get: (key: string) => { value: string } | undefined } };
  const fromNext = withCookies.cookies?.get?.(name)?.value;
  if (fromNext) return fromNext;
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export async function GET(req: Request) {
  return handleAction(req);
}

export async function POST(req: Request) {
  return handleAction(req);
}

async function resolveAction(req: Request): Promise<string> {
  let action = new URL(req.url).searchParams.get("action");
  if (!action) {
    try {
      const body = await req.json().catch(() => ({}));
      if (body && typeof body === "object" && "action" in body) {
        action = String((body as { action: string }).action);
      }
    } catch {
      /* ignore */
    }
  }
  return action || "";
}

function rateScope(action: string): keyof typeof LIMITS {
  if (action === "generate" || action === "inbox") return action;
  return "unknown";
}

async function handleAction(req: Request) {
  const action = await resolveAction(req);
  const scope = rateScope(action);
  const rule = LIMITS[scope];
  const limited = await consumeRateLimit({
    scope: `tempmail-${scope}`,
    subject: clientIpFromRequest(req),
    limit: rule.limit,
    windowMs: rule.windowMs,
  });
  if (!limited.configured) {
    return json({ ok: false, message: "Temporary email is temporarily unavailable." }, 503);
  }
  if (!limited.decision.allowed) {
    return json(
      {
        ok: false,
        message: `Too many requests. Try again in ${limited.decision.retryAfterSec} seconds.`,
        retryAfterSec: limited.decision.retryAfterSec,
      },
      429,
      { "Retry-After": String(limited.decision.retryAfterSec) },
    );
  }

  if (e2eMocksEnabled()) return e2eInbox(req, action);

  const configError = testmailConfigError();
  if (configError) {
    return json({ ok: false, message: configError }, 503);
  }
  if (!inboxSecret()) {
    return json({ ok: false, message: "Temporary email is temporarily unavailable." }, 503);
  }
  const apikey = resolveTestmailApiKey();
  const namespace = resolveTestmailNamespace();

  if (action === "generate") {
    const tag = newInboxTag();
    const token = sealInboxCookie(tag);
    if (!token) {
      return json({ ok: false, message: "Temporary email is temporarily unavailable." }, 503);
    }
    const res = json({
      ok: true,
      namespace,
      tag,
      email: `${namespace}.${tag}@inbox.testmail.app`,
      timestamp_from: Math.round(Date.now()),
    });
    res.cookies.set(INBOX_COOKIE, token, inboxCookieOptions());
    return res;
  }

  if (action === "inbox") {
    const url = new URL(req.url);
    const tag = url.searchParams.get("tag") || "";
    const claim = openInboxCookie(readCookie(req, INBOX_COOKIE));
    if (!claim || !isInboxTag(tag) || claim.tag !== tag) {
      return json({ ok: false, message: "Inbox not found." }, 404);
    }

    const limitRaw = parseInt(url.searchParams.get("limit") || "20", 10);
    const offsetRaw = parseInt(url.searchParams.get("offset") || "0", 10);
    const pageLimit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 20, 0), 20);
    const offset = Math.min(Math.max(Number.isFinite(offsetRaw) ? offsetRaw : 0, 0), 100);

    const params: Record<string, string | number> = {
      apikey,
      namespace,
      tag,
      limit: pageLimit,
      offset,
      from_parsed: "true",
    };
    const ts = url.searchParams.get("timestamp_from");
    if (ts && /^\d+$/.test(ts)) {
      params.timestamp_from = parseInt(ts, 10);
    }

    const res = await testmailGet(params, 20000);
    if (!res.ok || res.status >= 400) {
      return json({ ok: false, message: "Failed to query inbox." }, 502);
    }
    const data = res.data;
    if (data.result !== "success") {
      return json({ ok: false, message: "Unexpected API response." }, 502);
    }

    const emails: unknown[] = [];
    const rawEmails = (data.emails as unknown[]) || [];
    for (const raw of rawEmails) {
      if (!raw || typeof raw !== "object") continue;
      const e = raw as Record<string, unknown>;
      const timestamp = typeof e.timestamp === "number" ? e.timestamp : Number(e.timestamp);
      if (Number.isFinite(timestamp) && timestamp < claim.iat * 1000) continue;

      const fromParsed = e.from_parsed;
      let first: Record<string, unknown> | null = null;
      if (Array.isArray(fromParsed)) {
        first =
          fromParsed[0] && typeof fromParsed[0] === "object"
            ? (fromParsed[0] as Record<string, unknown>)
            : null;
      } else if (fromParsed && typeof fromParsed === "object" && "address" in (fromParsed as object)) {
        first = fromParsed as Record<string, unknown>;
      }
      const attachments: unknown[] = [];
      for (const a of (e.attachments as unknown[]) || []) {
        if (!a || typeof a !== "object") continue;
        const att = a as Record<string, unknown>;
        attachments.push({
          filename: typeof att.filename === "string" ? att.filename.slice(0, 200) : "attachment",
          size: att.size != null ? Number(att.size) : null,
          contentType: typeof att.contentType === "string" ? att.contentType.slice(0, 120) : null,
          downloadUrl: safeTestmailDownloadUrl(att.downloadUrl),
        });
      }
      emails.push({
        id: e.id ?? e.oid ?? e.messageId ?? null,
        tag: e.tag ?? null,
        from: typeof e.from === "string" ? e.from.slice(0, 300) : null,
        from_address: typeof first?.address === "string" ? first.address.slice(0, 300) : null,
        from_name: typeof first?.name === "string" && first.name !== "" ? String(first.name).slice(0, 200) : null,
        subject: typeof e.subject === "string" ? e.subject.slice(0, 300) : "(no subject)",
        text: plainEmailText(e.text),
        html: sanitizeEmailHtml(e.html),
        spf: e.SPF ?? e.spf ?? null,
        dkim: e.dkim ?? null,
        attachments,
        downloadUrl: safeTestmailDownloadUrl(e.downloadUrl),
        timestamp: Number.isFinite(timestamp) ? timestamp : null,
      });
    }

    return json({
      ok: true,
      count: emails.length,
      emails,
    });
  }

  return json({ ok: false, message: "Unknown action." }, 400);
}

/** Local browser tests only. Does not call Testmail. */
function e2eInbox(req: Request, action: string): NextResponse {
  if (!inboxSecret()) {
    return json({ ok: false, message: "Temporary email is temporarily unavailable." }, 503);
  }
  if (action === "generate") {
    const tag = newInboxTag();
    const token = sealInboxCookie(tag);
    if (!token) return json({ ok: false, message: "Temporary email is temporarily unavailable." }, 503);
    const res = json({
      ok: true,
      namespace: "e2e",
      tag,
      email: `e2e.${tag}@inbox.testmail.app`,
      timestamp_from: Math.round(Date.now()),
    });
    res.cookies.set(INBOX_COOKIE, token, inboxCookieOptions());
    return res;
  }
  if (action === "inbox") {
    const url = new URL(req.url);
    const tag = url.searchParams.get("tag") || "";
    const claim = openInboxCookie(readCookie(req, INBOX_COOKIE));
    if (!claim || !isInboxTag(tag) || claim.tag !== tag) {
      return json({ ok: false, message: "Inbox not found." }, 404);
    }
    return json({
      ok: true,
      count: 1,
      emails: [
        {
          id: `e2e-${tag}`,
          tag,
          from: "fixture@example.com",
          from_address: "fixture@example.com",
          from_name: "Fixture",
          subject: `Fixture for ${tag}`,
          text: "Mocked inbox message.",
          html: "<p>Mocked inbox message.</p>",
          attachments: [],
          timestamp: Date.now(),
        },
      ],
    });
  }
  return json({ ok: false, message: "Unknown action." }, 400);
}
