import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashPassword, verifyPassword } from "../password";

describe("password hashing", () => {
  it("verifies the original password and rejects others", () => {
    const stored = hashPassword("runexe.tech@gmail.com");
    assert.match(stored, /^scrypt\$/);
    assert.equal(verifyPassword("runexe.tech@gmail.com", stored), true);
    assert.equal(verifyPassword("wrong-password", stored), false);
  });
});
