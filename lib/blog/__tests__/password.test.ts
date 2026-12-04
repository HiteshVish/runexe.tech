import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashPassword, verifyPassword } from "../password";

describe("password hashing", () => {
  it("verifies the original password and rejects others", () => {
    const stored = hashPassword("correct-horse-battery");
    assert.match(stored, /^scrypt\$/);
    assert.equal(verifyPassword("correct-horse-battery", stored), true);
    assert.equal(verifyPassword("wrong-password", stored), false);
  });
});
