import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sanitiseCitationUrl, validatePublicHttpsUrl } from "../security/safe-url";

describe("validatePublicHttpsUrl", () => {
  it("accepts public https", () => {
    const r = validatePublicHttpsUrl("https://www.nist.gov/itl/ai-risk-management-framework");
    assert.equal(r.ok, true);
  });

  it("rejects javascript and data", () => {
    assert.equal(validatePublicHttpsUrl("javascript:alert(1)").ok, false);
    assert.equal(validatePublicHttpsUrl("data:text/html,hi").ok, false);
    assert.equal(validatePublicHttpsUrl("file:///etc/passwd").ok, false);
  });

  it("rejects localhost and loopback", () => {
    assert.equal(validatePublicHttpsUrl("http://localhost/x", { allowHttp: true }).ok, false);
    assert.equal(validatePublicHttpsUrl("https://127.0.0.1/x").ok, false);
  });

  it("rejects private IPv4", () => {
    assert.equal(validatePublicHttpsUrl("https://10.0.0.5/secret").ok, false);
    assert.equal(validatePublicHttpsUrl("https://192.168.1.1/").ok, false);
    assert.equal(validatePublicHttpsUrl("https://169.254.169.254/latest/meta-data").ok, false);
  });

  it("sanitiseCitationUrl drops unsafe urls", () => {
    assert.equal(sanitiseCitationUrl("javascript:x"), undefined);
    assert.ok(sanitiseCitationUrl("https://example.com/a")?.startsWith("https://"));
  });
});
