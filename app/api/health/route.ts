import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Process health only. This does not query D1, KV, R2, or the blog file.
 * Dependency checks belong in the monitoring guide, not on this route.
 */
export function GET() {
  return NextResponse.json(
    { status: "ok" },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
