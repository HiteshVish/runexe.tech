import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseBlogPost, slugifyTitle } from "../validate";

const basePost = {
  status: "draft",
  slug: "ai-agents-for-small-businesses",
  title: "AI Agents for Small Businesses",
  excerpt: "A practical look at where agents help and where they do not.",
  category: "Artificial Intelligence",
  date: "2026-03-15",
  readMinutes: 8,
  popularity: 50,
  cover: "/media/blog/ai-agents-abc.jpg",
  coverAlt: "Workflow illustration",
  author: "RunExe Editorial Team",
  intro: "Business owners hear the word agent used for ordinary automation.",
  sections: [
    {
      id: "problem",
      title: "The problem",
      blocks: [{ type: "p", text: "Labels matter less than architecture." }],
    },
  ],
};

describe("slugifyTitle", () => {
  it("lowercases and hyphenates", () => {
    assert.equal(slugifyTitle("AI Agents for SMEs!"), "ai-agents-for-smes");
  });

  it("trims trailing hyphens after length cut", () => {
    const long = "a".repeat(100);
    const slug = slugifyTitle(long);
    assert.ok(slug.length <= 80);
    assert.ok(!slug.endsWith("-"));
  });
});

describe("parseBlogPost", () => {
  it("accepts a valid legacy-shaped draft", () => {
    const result = parseBlogPost(basePost);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.post.status, "draft");
      assert.equal(result.post.sections.length, 1);
    }
  });

  it("accepts references without url for old rows", () => {
    const result = parseBlogPost({
      ...basePost,
      references: [{ source: "NIST", title: "AI RMF", year: "2023" }],
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.post.references?.[0].source, "NIST");
      assert.equal(result.post.references?.[0].url, undefined);
    }
  });

  it("accepts optional reference url", () => {
    const result = parseBlogPost({
      ...basePost,
      references: [
        {
          source: "NIST",
          title: "AI RMF",
          year: "2023",
          url: "https://www.nist.gov/itl/ai-risk-management-framework",
        },
      ],
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.ok(result.post.references?.[0].url?.startsWith("https://"));
    }
  });

  it("rejects invalid slug", () => {
    const result = parseBlogPost({ ...basePost, slug: "Bad Slug" });
    assert.equal(result.ok, false);
  });

  it("rejects empty sections", () => {
    const result = parseBlogPost({ ...basePost, sections: [] });
    assert.equal(result.ok, false);
  });
});
