import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { metaphorFromTopic } from "../ai/art-director";
import { buildRegenPrompt } from "../ai/cover";

describe("buildRegenPrompt", () => {
  it("keeps custom prompt as the creative subject", () => {
    const prompt = buildRegenPrompt({
      customPrompt: "Split-screen rail versus decision hub",
      title: "AI Workflow vs AI Agent",
      excerpt: "Which architecture fits.",
      existingPrompt: "should not win",
    });
    assert.match(prompt, /Split-screen rail versus decision hub/);
    assert.match(prompt, /no letters|no text/i);
  });

  it("falls back to existing prompt then concept then title", () => {
    assert.match(
      buildRegenPrompt({
        title: "RAG for SMEs",
        excerpt: "Company data",
        existingPrompt: "Trusted document library metaphor",
      }),
      /Trusted document library/,
    );
  });

  it("builds a workload-shift metaphor from the topic", () => {
    const metaphor = metaphorFromTopic(
      "The AI Workload Shift: Why Automation Changes Your Job Rather Than Reducing It",
      "Automation reshapes roles.",
    );
    assert.match(metaphor, /task blocks|rail|transformation/i);
    assert.doesNotMatch(metaphor, /\bRAK\b|letters|typography/i);
  });
});
