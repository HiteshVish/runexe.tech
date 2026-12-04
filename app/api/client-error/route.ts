import { NextResponse } from "next/server";
import { logError } from "@/lib/log/log";
import { safePath } from "@/lib/log/redact";
import { clientIpFromRequest } from "@/lib/security/client-ip";
import { consumeRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

const NAME_RE = /^[A-Za-z][A-Za-z0-9_:-]{0,40}$/;

export async function POST(request: Request) {
  const limited = await consumeRateLimit({
    scope: "client-error",
    subject: clientIpFromRequest(request),
    limit: 20,
    windowMs: 60 * 1000,
  });
  if (!limited.configured || !limited.decision.allowed) {
    return NextResponse.json({ ok: false }, { status: limited.configured ? 429 : 503, headers: { "Cache-Control": "no-store" } });
  }

  let body: { name?: unknown; path?: unknown } = {};
  try {
    body = (await request.json()) as { name?: unknown; path?: unknown };
  } catch {
    return NextResponse.json({ ok: false }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const name = typeof body.name === "string" && NAME_RE.test(body.name) ? body.name : "Error";
  const path = typeof body.path === "string" ? safePath(body.path) : "";
  const requestId = request.headers.get("x-request-id");
  logError({ scope: "client", requestId, name, path });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
