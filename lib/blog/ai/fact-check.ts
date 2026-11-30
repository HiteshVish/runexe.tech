import "server-only";
import { callGemini, parseJsonFromModel } from "@/lib/blog/ai/gemini";
import { FACT_CHECKER_SYSTEM_PROMPT } from "@/lib/blog/ai/prompts";
import {
  FactCheckResultSchema,
  type FactCheckResult,
  type ResearchBrief,
  type WriterArticle,
} from "@/lib/blog/ai/schemas";
import { writeArticle } from "@/lib/blog/ai/writer";

const FACT_GEMINI_SCHEMA = {
  type: "OBJECT",
  properties: {
    pass: { type: "BOOLEAN" },
    score: { type: "NUMBER" },
    factualScore: { type: "NUMBER" },
    usefulnessScore: { type: "NUMBER" },
    clarityScore: { type: "NUMBER" },
    originalityScore: { type: "NUMBER" },
    seoQualityScore: { type: "NUMBER" },
    runexeIntegrityScore: { type: "NUMBER" },
    issues: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          severity: { type: "STRING", enum: ["blocker", "major", "minor"] },
          code: { type: "STRING" },
          text: { type: "STRING" },
          suggestedFix: { type: "STRING" },
        },
        required: ["severity", "code", "text", "suggestedFix"],
      },
    },
    unsupportedClaims: { type: "ARRAY", items: { type: "STRING" } },
    requiredRewrites: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: [
    "pass",
    "score",
    "factualScore",
    "usefulnessScore",
    "clarityScore",
    "originalityScore",
    "seoQualityScore",
    "runexeIntegrityScore",
  ],
};

function localHeuristics(article: WriterArticle, brief: ResearchBrief): string[] {
  const blockers: string[] = [];
  const blob = JSON.stringify(article).toLowerCase();
  if (/\b\d{2,3}%\b/.test(blob) && brief.researchStatus === "unavailable") {
    blockers.push("Percentage claims present while research is unavailable.");
  }
  if (/runexe helped .+ (save|cut|increase|reduce)/i.test(blob)) {
    blockers.push("Possible invented RunExe client result.");
  }
  if (/studies show|research shows|according to a recent survey/i.test(blob) && brief.sources.length === 0) {
    blockers.push("Attribution language without sources.");
  }
  if (/in today's fast-paced|game.?changer|revolutionising everything/i.test(blob)) {
    blockers.push("Marketing hype phrasing detected.");
  }
  return blockers;
}

export async function factCheckArticle(
  article: WriterArticle,
  brief: ResearchBrief,
): Promise<{ result: FactCheckResult; model: string }> {
  const local = localHeuristics(article, brief);
  const user = [
    "Fact-check this article against the ResearchBrief.",
    "ResearchBrief:",
    JSON.stringify(brief),
    "Article:",
    JSON.stringify(article),
    local.length ? `Local heuristic flags:\n${local.map((l) => `- ${l}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const call = await callGemini({
    role: "editor",
    system: FACT_CHECKER_SYSTEM_PROMPT,
    user,
    temperature: 0.1,
    responseSchema: FACT_GEMINI_SCHEMA,
  });

  let parsed = FactCheckResultSchema.safeParse(parseJsonFromModel(call.text));
  if (!parsed.success) {
    parsed = FactCheckResultSchema.safeParse({
      pass: false,
      score: 50,
      factualScore: 50,
      usefulnessScore: 50,
      clarityScore: 50,
      originalityScore: 50,
      seoQualityScore: 50,
      runexeIntegrityScore: local.some((l) => /RunExe/i.test(l)) ? 0 : 100,
      issues: [
        {
          severity: "major",
          code: "SCHEMA",
          text: "Fact checker returned invalid JSON.",
          suggestedFix: "Re-run fact check.",
        },
      ],
      unsupportedClaims: [],
      requiredRewrites: ["Re-run fact check with valid schema."],
    });
  }

  let result = parsed.success
    ? parsed.data
    : FactCheckResultSchema.parse({
        pass: false,
        score: 40,
        factualScore: 40,
        usefulnessScore: 40,
        clarityScore: 40,
        originalityScore: 40,
        seoQualityScore: 40,
        runexeIntegrityScore: 50,
        issues: [],
        unsupportedClaims: [],
        requiredRewrites: [],
      });

  for (const flag of local) {
    result.issues.push({
      severity: "blocker",
      code: "LOCAL_HEURISTIC",
      text: flag,
      suggestedFix: "Remove or evidence the claim.",
    });
    result.pass = false;
  }

  const blockers = result.issues.filter((i) => i.severity === "blocker");
  const pass =
    result.pass &&
    blockers.length === 0 &&
    result.score >= 85 &&
    result.factualScore >= 90 &&
    result.usefulnessScore >= 80 &&
    result.runexeIntegrityScore === 100;

  result = { ...result, pass };

  return { result, model: call.model };
}

/** Fact-check with up to 2 rewrite cycles. */
export async function factCheckWithRewrites(
  article: WriterArticle,
  brief: ResearchBrief,
): Promise<{ article: WriterArticle; factCheck: FactCheckResult; rewrites: number; model: string }> {
  let current = article;
  let rewrites = 0;
  let lastModel = "";
  let lastCheck: FactCheckResult | null = null;

  for (let cycle = 0; cycle < 3; cycle++) {
    const { result, model } = await factCheckArticle(current, brief);
    lastCheck = result;
    lastModel = model;
    if (result.pass) {
      return { article: current, factCheck: result, rewrites, model };
    }
    if (cycle === 2 || !result.requiredRewrites.length) break;
    const rewritten = await writeArticle(brief, { rewriteNotes: result.requiredRewrites });
    current = rewritten.article;
    rewrites += 1;
  }

  return {
    article: current,
    factCheck: lastCheck!,
    rewrites,
    model: lastModel,
  };
}
