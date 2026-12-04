import { enforceSpeedLimit, speedTestHeaders } from "@/lib/speed-test/limits";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = await enforceSpeedLimit(request, "ping");
  if (blocked) return blocked;
  return Response.json({ t: Date.now() }, { headers: speedTestHeaders() });
}
