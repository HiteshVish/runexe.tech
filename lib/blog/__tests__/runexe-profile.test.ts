import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { filterInternalLinks, isAllowedInternalUrl } from "../runexe-profile";

describe("runexe-profile allowlist", () => {
  it("allows known routes and blog slugs", () => {
    assert.equal(isAllowedInternalUrl("/#contact"), true);
    assert.equal(isAllowedInternalUrl("/projects"), true);
    assert.equal(isAllowedInternalUrl("/blog/ai-agents-for-smes"), true);
  });

  it("rejects invented paths", () => {
    assert.equal(isAllowedInternalUrl("/secret-admin"), false);
    assert.equal(isAllowedInternalUrl("https://evil.example"), false);
  });

  it("filters link lists", () => {
    const links = filterInternalLinks([
      { url: "/#services", reason: "Services" },
      { url: "/not-real", reason: "Nope" },
    ]);
    assert.equal(links.length, 1);
    assert.equal(links[0].url, "/#services");
  });
});
