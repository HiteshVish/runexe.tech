import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertResearchAllowsWrite } from "@/lib/blog/ai/research";
import { ResearchBriefSchema, SourceRecordSchema } from "@/lib/blog/ai/schemas";

function baseBrief(overrides: Record<string, unknown> = {}) {
  return ResearchBriefSchema.parse({
    researchStatus: "partial",
    topic: "AI agents for SMEs",
    canonicalTopic: "AI agents for SMEs",
    readerProblem: "Teams confuse agents with chatbots.",
    primaryAudience: "Founders",
    whyNow: "Automation decisions are accelerating.",
    searchIntent: "informational",
    plainEnglishDefinition: "An AI agent is software that can plan and act toward a goal.",
    runexeRelevance: { relevant: true, verifiedCapabilities: ["AI Automation"], reason: "Fits automation work." },
    researchedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  });
}

describe("research write gates", () => {
  it("allows partial research without the override flag", () => {
    const result = assertResearchAllowsWrite(baseBrief({ researchStatus: "partial" }), false);
    assert.equal(result.ok, true);
  });

  it("blocks unavailable research unless override is set", () => {
    const blocked = assertResearchAllowsWrite(baseBrief({ researchStatus: "unavailable" }), false);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.code, "RESEARCH_UNAVAILABLE");

    const allowed = assertResearchAllowsWrite(baseBrief({ researchStatus: "unavailable" }), true);
    assert.equal(allowed.ok, true);
  });
});

describe("source url coercion", () => {
  it("drops invalid source urls instead of failing the record", () => {
    const parsed = SourceRecordSchema.parse({
      id: "s1",
      url: "not-a-url",
      title: "Example",
      publisher: "Example Pub",
      retrievedAt: "2026-12-01T00:00:00.000Z",
      sourceType: "article",
      authorityLevel: "secondary",
      summary: "A summary",
    });
    assert.equal(parsed.url, undefined);
  });

  it("keeps https source urls", () => {
    const parsed = SourceRecordSchema.parse({
      id: "s1",
      url: "https://example.com/docs",
      title: "Example",
      publisher: "Example Pub",
      retrievedAt: "2026-12-01T00:00:00.000Z",
      sourceType: "docs",
      authorityLevel: "primary",
      summary: "A summary",
    });
    assert.equal(parsed.url, "https://example.com/docs");
  });
});
