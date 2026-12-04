import { UPLOAD_MAX_BYTES, UPLOAD_TIMEOUT_MS, enforceSpeedLimit, speedTestHeaders } from "@/lib/speed-test/limits";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = await enforceSpeedLimit(request, "upload", UPLOAD_MAX_BYTES);
  if (blocked) return blocked;

  const started = Date.now();
  let receivedBytes = 0;
  const body = request.body;
  if (body) {
    const reader = body.getReader();
    const timer = setTimeout(() => {
      reader.cancel().catch(() => undefined);
    }, UPLOAD_TIMEOUT_MS);
    try {
      for (;;) {
        if (receivedBytes >= UPLOAD_MAX_BYTES || Date.now() - started > UPLOAD_TIMEOUT_MS) {
          await reader.cancel().catch(() => undefined);
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;
        const size = value?.byteLength ?? 0;
        if (receivedBytes + size > UPLOAD_MAX_BYTES) {
          receivedBytes = UPLOAD_MAX_BYTES;
          await reader.cancel().catch(() => undefined);
          break;
        }
        receivedBytes += size;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  return Response.json(
    { receivedBytes, serverTimeMs: Date.now() - started },
    { headers: speedTestHeaders() },
  );
}
