import { randomBytes } from "crypto";
import { DOWNLOAD_MAX_BYTES, DOWNLOAD_TIMEOUT_MS, enforceSpeedLimit, speedTestHeaders } from "@/lib/speed-test/limits";

export const dynamic = "force-dynamic";

const CHUNK = randomBytes(65_536);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = Number(url.searchParams.get("bytes") ?? DOWNLOAD_MAX_BYTES);
  const total = Number.isFinite(raw) ? Math.min(DOWNLOAD_MAX_BYTES, Math.max(1, Math.floor(raw))) : DOWNLOAD_MAX_BYTES;
  const blocked = await enforceSpeedLimit(request, "download", total);
  if (blocked) return blocked;

  const started = Date.now();
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= total || Date.now() - started > DOWNLOAD_TIMEOUT_MS) {
        controller.close();
        return;
      }
      const remaining = total - sent;
      const slice = remaining >= CHUNK.length ? CHUNK : CHUNK.subarray(0, remaining);
      controller.enqueue(slice);
      sent += slice.length;
    },
  });

  return new Response(stream, {
    headers: speedTestHeaders({
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "identity",
    }),
  });
}
