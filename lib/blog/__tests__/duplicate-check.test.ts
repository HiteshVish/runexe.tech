import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkSemanticDuplicate, jaccard, tokenize } from "../ai/duplicate-check";

describe("duplicate-check", () => {
  it("tokenizes and scores overlap", () => {
    const a = tokenize("AI agents for small businesses");
    const b = tokenize("AI agents for SMEs and small businesses");
    assert.ok(jaccard(a, b) > 0.4);
  });

  it("flags near-duplicate titles", () => {
    const result = checkSemanticDuplicate(
      "AI Agents for Small Businesses: What to Automate First",
      [
        {
          slug: "ai-agents-for-small-businesses",
          title: "AI Agents for Small Businesses: What Should You Automate First?",
          excerpt: "A practical look at agents versus workflows.",
        },
      ],
      0.45,
    );
    assert.equal(result.isDuplicate, true);
    assert.ok(result.closest);
  });

  it("allows distinct topics", () => {
    const result = checkSemanticDuplicate(
      "Cloud cost optimisation before migration",
      [
        {
          slug: "ai-agents-for-small-businesses",
          title: "AI Agents for Small Businesses",
          excerpt: "Agents and workflows.",
        },
      ],
      0.55,
    );
    assert.equal(result.isDuplicate, false);
  });
});
