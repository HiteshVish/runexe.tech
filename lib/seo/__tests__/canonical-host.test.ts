import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalRedirectUrl } from "../canonical-host";

describe("canonicalRedirectUrl", () => {
  it("sends www to the apex and keeps the path and query", () => {
    assert.equal(
      canonicalRedirectUrl({
        host: "www.runexe.tech",
        forwardedProto: "https",
        pathname: "/tools/invoice",
        search: "?currency=INR",
      }),
      "https://runexe.tech/tools/invoice?currency=INR",
    );
  });

  it("upgrades HTTP on the apex host", () => {
    assert.equal(
      canonicalRedirectUrl({
        host: "runexe.tech",
        forwardedProto: "http",
        pathname: "/blog",
        search: "",
      }),
      "https://runexe.tech/blog",
    );
  });

  it("folds www and HTTP into a single hop", () => {
    assert.equal(
      canonicalRedirectUrl({
        host: "WWW.runexe.tech",
        forwardedProto: "http, https",
        pathname: "/",
        search: "?q=1",
      }),
      "https://runexe.tech/?q=1",
    );
  });

  it("does not redirect the canonical host or local development", () => {
    assert.equal(
      canonicalRedirectUrl({
        host: "runexe.tech",
        forwardedProto: "https",
        pathname: "/privacy",
        search: "",
      }),
      null,
    );
    assert.equal(
      canonicalRedirectUrl({
        host: "127.0.0.1:3467",
        forwardedProto: null,
        pathname: "/",
        search: "",
      }),
      null,
    );
  });
});
