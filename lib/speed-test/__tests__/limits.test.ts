import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DOWNLOAD_MAX_BYTES, UPLOAD_MAX_BYTES } from "../limits";
import { resetMemoryRateLimitsForTests } from "../../security/rate-limit";

describe("speed test limits", () => {
  it("clamps a huge download and stops reading past the upload cap", async () => {
    delete process.env.VERCEL;
    delete process.env.CF_D1_DATABASE_ID;
    resetMemoryRateLimitsForTests();

    const { GET } = await import("../../../app/api/speed-test/download/route");
    const download = await GET(new Request(`http://localhost:3000/api/speed-test/download?bytes=${DOWNLOAD_MAX_BYTES * 10}`));
    assert.equal(download.status, 200);
    assert.equal(download.headers.get("cache-control")?.includes("no-store"), true);
    const reader = download.body?.getReader();
    assert.ok(reader);
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value?.byteLength ?? 0;
      if (received > DOWNLOAD_MAX_BYTES) break;
    }
    assert.ok(received <= DOWNLOAD_MAX_BYTES);
    assert.ok(received > 0);

    const payload = new Uint8Array(UPLOAD_MAX_BYTES + 50_000);
    const { POST } = await import("../../../app/api/speed-test/upload/route");
    const upload = await POST(new Request("http://localhost:3000/api/speed-test/upload", {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: payload,
    }));
    const body = await upload.json();
    assert.equal(upload.status, 200);
    assert.equal(body.receivedBytes, UPLOAD_MAX_BYTES);
  });
});