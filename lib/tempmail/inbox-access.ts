import { createHmac, randomBytes, timingSafeEqual } from "crypto";

/** How long a generated inbox can be read by the browser that created it. */
export const INBOX_TTL_SEC = 2 * 60 * 60;
export const INBOX_COOKIE = "tempmail_inbox";
const MIN_SECRET_LENGTH = 32;

type InboxClaim = { tag: string; exp: number; iat: number };

export function inboxSecret(): string | null {
  const value = process.env.TEMPMAIL_INBOX_SECRET?.trim() ?? "";
  return value.length >= MIN_SECRET_LENGTH ? value : null;
}

export function newInboxTag(): string {
  return randomBytes(16).toString("hex");
}

export function isInboxTag(tag: string): boolean {
  return /^[a-f0-9]{32}$/.test(tag);
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/** HttpOnly cookie value. The tag is bound to this browser until `exp`. */
export function sealInboxCookie(tag: string, nowMs = Date.now(), secret = inboxSecret()): string | null {
  if (!secret || !isInboxTag(tag)) return null;
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + INBOX_TTL_SEC;
  const payload = Buffer.from(JSON.stringify({ tag, exp, iat } satisfies InboxClaim), "utf8").toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function openInboxCookie(token: string | undefined, nowMs = Date.now(), secret = inboxSecret()): InboxClaim | null {
  if (!token || !secret) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = sign(payload, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const claim = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as InboxClaim;
    if (!isInboxTag(claim.tag) || typeof claim.exp !== "number" || typeof claim.iat !== "number") return null;
    if (claim.exp <= Math.floor(nowMs / 1000)) return null;
    return claim;
  } catch {
    return null;
  }
}

export function inboxCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/api/tempmail",
    maxAge: INBOX_TTL_SEC,
  };
}

/** Provider attachment links only. Anything else is dropped. */
export function safeTestmailDownloadUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (host !== "testmail.app" && !host.endsWith(".testmail.app")) return null;
    return url.toString();
  } catch {
    return null;
  }
}
