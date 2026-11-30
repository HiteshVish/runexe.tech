import "server-only";
import { callGemini, parseJsonFromModel } from "@/lib/blog/ai/gemini";
import { TOPIC_RESEARCHER_SYSTEM_PROMPT } from "@/lib/blog/ai/prompts";
import { ResearchBriefSchema, type ResearchBrief } from "@/lib/blog/ai/schemas";
import { AiError } from "@/lib/blog/ai/provider";
import { capabilityPromptBlock } from "@/lib/blog/runexe-profile";

/** Gemini JSON schema for ResearchBrief (subset for responseSchema). */
const RESEARCH_BRIEF_GEMINI_SCHEMA = {
  type: "OBJECT",
  properties: {
    researchStatus: { type: "STRING", enum: ["verified", "partial", "unavailable"] },
    topic: { type: "STRING" },
    canonicalTopic: { type: "STRING" },
    readerProblem: { type: "STRING" },
    primaryAudience: { type: "STRING" },
    whyNow: { type: "STRING" },
    searchIntent: {
      type: "STRING",
      enum: ["informational", "commercial-investigation", "implementation", "comparison"],
    },
    plainEnglishDefinition: { type: "STRING" },
    keyQuestions: { type: "ARRAY", items: { type: "STRING" } },
    verifiedFacts: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          claim: { type: "STRING" },
          sourceIds: { type: "ARRAY", items: { type: "STRING" } },
          confidence: { type: "STRING", enum: ["high", "medium"] },
          asOfDate: { type: "STRING" },
        },
        required: ["claim", "sourceIds", "confidence"],
      },
    },
    disputedOrUncertainClaims: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          claim: { type: "STRING" },
          explanation: { type: "STRING" },
          sourceIds: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["claim", "explanation"],
      },
    },
    terminology: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          term: { type: "STRING" },
          simpleDefinition: { type: "STRING" },
          optionalAnalogy: { type: "STRING" },
        },
        required: ["term", "simpleDefinition"],
      },
    },
    readerDecisions: { type: "ARRAY", items: { type: "STRING" } },
    practicalUseCases: { type: "ARRAY", items: { type: "STRING" } },
    nonUseCases: { type: "ARRAY", items: { type: "STRING" } },
    implementationSteps: { type: "ARRAY", items: { type: "STRING" } },
    risksAndTradeoffs: { type: "ARRAY", items: { type: "STRING" } },
    indiaConsiderations: { type: "ARRAY", items: { type: "STRING" } },
    globalConsiderations: { type: "ARRAY", items: { type: "STRING" } },
    runexeRelevance: {
      type: "OBJECT",
      properties: {
        relevant: { type: "BOOLEAN" },
        verifiedCapabilities: { type: "ARRAY", items: { type: "STRING" } },
        reason: { type: "STRING" },
      },
      required: ["relevant", "reason"],
    },
    suggestedInternalLinks: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          url: { type: "STRING" },
          reason: { type: "STRING" },
          verified: { type: "BOOLEAN" },
        },
        required: ["url", "reason"],
      },
    },
    sources: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          id: { type: "STRING" },
          url: { type: "STRING" },
          title: { type: "STRING" },
          publisher: { type: "STRING" },
          publishedAt: { type: "STRING" },
          updatedAt: { type: "STRING" },
          retrievedAt: { type: "STRING" },
          sourceType: { type: "STRING" },
          authorityLevel: { type: "STRING", enum: ["primary", "secondary", "tertiary"] },
          summary: { type: "STRING" },
          factualClaims: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["id", "title", "publisher", "retrievedAt", "sourceType", "authorityLevel", "summary"],
      },
    },
    researchQueries: { type: "ARRAY", items: { type: "STRING" } },
    researchedAt: { type: "STRING" },
  },
  required: [
    "researchStatus",
    "topic",
    "canonicalTopic",
    "readerProblem",
    "primaryAudience",
    "whyNow",
    "searchIntent",
    "plainEnglishDefinition",
    "runexeRelevance",
    "researchedAt",
  ],
};

export type ResearchResult = {
  brief: ResearchBrief;
  model: string;
  groundingUsed: boolean;
  warnings: string[];
};

function unavailableBrief(topic: string, reason: string): ResearchBrief {
  const now = new Date().toISOString();
  return ResearchBriefSchema.parse({
    researchStatus: "unavailable",
    topic,
    canonicalTopic: topic,
    readerProblem: "Research could not be completed for this topic.",
    primaryAudience: "Business decision-makers",
    whyNow: reason,
    searchIntent: "informational",
    plainEnglishDefinition: topic,
    keyQuestions: [],
    verifiedFacts: [],
    disputedOrUncertainClaims: [],
    terminology: [],
    readerDecisions: [],
    practicalUseCases: [],
    nonUseCases: [],
    implementationSteps: [],
    risksAndTradeoffs: ["Do not treat this draft as current researched guidance."],
    runexeRelevance: { relevant: false, verifiedCapabilities: [], reason: "Research unavailable." },
    suggestedInternalLinks: [],
    sources: [],
    researchQueries: [],
    researchedAt: now,
  });
}

function coerceBrief(raw: unknown, topic: string, researchedAt: string): ResearchBrief | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const patched = {
    ...obj,
    topic: typeof obj.topic === "string" && obj.topic.trim() ? obj.topic : topic,
    canonicalTopic:
      typeof obj.canonicalTopic === "string" && obj.canonicalTopic.trim() ? obj.canonicalTopic : topic,
    researchedAt: typeof obj.researchedAt === "string" && obj.researchedAt.trim() ? obj.researchedAt : researchedAt,
    keyQuestions: Array.isArray(obj.keyQuestions) ? obj.keyQuestions : [],
    verifiedFacts: Array.isArray(obj.verifiedFacts) ? obj.verifiedFacts : [],
    disputedOrUncertainClaims: Array.isArray(obj.disputedOrUncertainClaims) ? obj.disputedOrUncertainClaims : [],
    terminology: Array.isArray(obj.terminology) ? obj.terminology : [],
    readerDecisions: Array.isArray(obj.readerDecisions) ? obj.readerDecisions : [],
    practicalUseCases: Array.isArray(obj.practicalUseCases) ? obj.practicalUseCases : [],
    nonUseCases: Array.isArray(obj.nonUseCases) ? obj.nonUseCases : [],
    implementationSteps: Array.isArray(obj.implementationSteps) ? obj.implementationSteps : [],
    risksAndTradeoffs: Array.isArray(obj.risksAndTradeoffs) ? obj.risksAndTradeoffs : [],
    suggestedInternalLinks: Array.isArray(obj.suggestedInternalLinks) ? obj.suggestedInternalLinks : [],
    sources: Array.isArray(obj.sources) ? obj.sources : [],
    researchQueries: Array.isArray(obj.researchQueries) ? obj.researchQueries : [],
    runexeRelevance:
      obj.runexeRelevance && typeof obj.runexeRelevance === "object"
        ? obj.runexeRelevance
        : { relevant: false, verifiedCapabilities: [], reason: "Not assessed." },
  };
  const parsed = ResearchBriefSchema.safeParse(patched);
  return parsed.success ? parsed.data : null;
}

function requestContext(input: {
  topic: string;
  angle?: string;
  audience?: string;
  region?: string;
  depth?: "standard" | "deep";
}): string {
  return [
    `TOPIC: ${input.topic}`,
    input.angle ? `ANGLE: ${input.angle}` : "",
    input.audience ? `AUDIENCE: ${input.audience}` : "",
    input.region ? `REGION: ${input.region}` : "",
    `DEPTH: ${input.depth ?? "standard"}`,
    capabilityPromptBlock(),
  ]
    .filter(Boolean)
    .join("\n");
}

async function extractBriefFromNotes(
  topic: string,
  notes: string,
  researchedAt: string,
  preferredStatus: "verified" | "partial",
): Promise<{ brief: ResearchBrief | null; model: string }> {
  const extract = await callGemini({
    role: "research",
    system: TOPIC_RESEARCHER_SYSTEM_PROMPT,
    user: [
      "Convert the research notes below into a ResearchBrief JSON object only.",
      `TOPIC fallback: ${topic}`,
      `researchedAt must be ${researchedAt}`,
      `Prefer researchStatus "${preferredStatus}" unless evidence is clearly missing — then use "partial".`,
      "Never invent source URLs. Omit url when unknown.",
      "Fill practical fields even if sources are sparse so an editor can draft carefully.",
      "",
      notes,
    ].join("\n"),
    temperature: 0.1,
    responseSchema: RESEARCH_BRIEF_GEMINI_SCHEMA,
    maxOutputTokens: 8192,
  });
  try {
    const raw = parseJsonFromModel(extract.text);
    return { brief: coerceBrief(raw, topic, researchedAt), model: extract.model };
  } catch {
    return { brief: null, model: extract.model };
  }
}

/** Knowledge-only research when Search grounding is unavailable or rate-limited. */
async function knowledgeBrief(input: {
  topic: string;
  angle?: string;
  audience?: string;
  region?: string;
  depth?: "standard" | "deep";
  researchedAt: string;
}): Promise<{ brief: ResearchBrief | null; model: string }> {
  const result = await callGemini({
    role: "research",
    system: TOPIC_RESEARCHER_SYSTEM_PROMPT,
    user: [
      "Build a careful ResearchBrief JSON for this topic using established technical knowledge only.",
      "Do NOT invent live news, statistics, or URLs.",
      'Set researchStatus to "partial".',
      "Mark uncertain claims clearly. Prefer durable principles over date-sensitive claims.",
      `researchedAt must be ${input.researchedAt}`,
      requestContext(input),
    ].join("\n"),
    temperature: 0.25,
    responseSchema: RESEARCH_BRIEF_GEMINI_SCHEMA,
    maxOutputTokens: 8192,
  });
  try {
    const raw = parseJsonFromModel(result.text);
    const brief = coerceBrief(raw, input.topic, input.researchedAt);
    if (!brief) return { brief: null, model: result.model };
    return {
      brief: {
        ...brief,
        researchStatus: brief.researchStatus === "verified" ? "partial" : brief.researchStatus,
      },
      model: result.model,
    };
  } catch {
    return { brief: null, model: result.model };
  }
}

/**
 * Research with optional Search grounding, then ResearchBrief extraction.
 * Falls back to knowledge-based partial briefs when grounding/quota fails.
 */
export async function runResearch(input: {
  topic: string;
  angle?: string;
  audience?: string;
  region?: string;
  depth?: "standard" | "deep";
}): Promise<ResearchResult> {
  const warnings: string[] = [];
  const researchedAt = new Date().toISOString();
  let model = "unknown";
  let groundingUsed = false;

  try {
    // Phase 1: prose research (grounding best-effort; never pair with JSON schema).
    let notes = "";
    try {
      const grounded = await callGemini({
        role: "research",
        system: TOPIC_RESEARCHER_SYSTEM_PROMPT,
        user: [
          "Research this article topic for an editor. Write structured research notes (not an article).",
          "Cover: reader problem, plain definition, what is current vs evergreen, practical use cases,",
          "non-use cases, implementation steps, risks, India/global notes if relevant, and RunExe fit.",
          "Cite real sources with titles/publishers when Search is available. Never invent URLs.",
          requestContext(input),
        ].join("\n"),
        temperature: 0.2,
        useGrounding: true,
        maxOutputTokens: 8192,
      });
      notes = grounded.text;
      model = grounded.model;
      groundingUsed = grounded.groundingUsed;
      if (!groundingUsed) {
        warnings.push("Search grounding was unavailable; using model knowledge with caution.");
      }
    } catch (err) {
      const message = err instanceof AiError ? err.message : "Grounded research failed.";
      warnings.push(message);
    }

    // Phase 2: extract JSON brief from notes when we have them.
    if (notes.trim()) {
      const extracted = await extractBriefFromNotes(
        input.topic,
        notes,
        researchedAt,
        groundingUsed ? "verified" : "partial",
      );
      model = extracted.model || model;
      if (extracted.brief) {
        let brief = extracted.brief;
        if (!groundingUsed && brief.researchStatus === "verified") {
          brief = { ...brief, researchStatus: "partial" };
        }
        if (brief.researchStatus !== "unavailable" && brief.sources.filter((s) => s.url).length < 2) {
          if (brief.researchStatus === "verified") brief = { ...brief, researchStatus: "partial" };
          warnings.push("Fewer than two sourced URLs; treat claims cautiously.");
        }
        if (brief.researchStatus !== "unavailable") {
          return { brief, model, groundingUsed, warnings };
        }
        warnings.push(brief.whyNow || "Model marked research unavailable.");
      } else {
        warnings.push("Research brief extraction failed schema validation.");
      }
    }

    // Phase 3: knowledge-only JSON brief so writing can still proceed.
    const knowledge = await knowledgeBrief({ ...input, researchedAt });
    model = knowledge.model || model;
    if (knowledge.brief && knowledge.brief.researchStatus !== "unavailable") {
      warnings.push("Draft research is knowledge-based (not live web-verified). Review carefully before publish.");
      return {
        brief: { ...knowledge.brief, researchStatus: "partial" },
        model,
        groundingUsed: false,
        warnings,
      };
    }

    return {
      brief: unavailableBrief(input.topic, warnings[0] || "Research could not be completed."),
      model,
      groundingUsed: false,
      warnings,
    };
  } catch (err) {
    const message = err instanceof AiError ? err.message : "Research failed.";
    warnings.push(message);
    return {
      brief: unavailableBrief(input.topic, message),
      model,
      groundingUsed: false,
      warnings,
    };
  }
}

export function assertResearchAllowsWrite(
  brief: ResearchBrief,
  allowWithoutResearch: boolean,
): { ok: true } | { ok: false; error: string; code: "RESEARCH_UNAVAILABLE" } {
  // Partial / verified always OK. Unavailable only blocked when admin did not opt in.
  if (brief.researchStatus === "unavailable" && !allowWithoutResearch) {
    return {
      ok: false,
      code: "RESEARCH_UNAVAILABLE",
      error:
        "Live research could not be completed (often a Gemini Search quota/rate-limit). Tick “Allow draft without current research” to continue with a carefully labelled draft, or wait and retry.",
    };
  }
  return { ok: true };
}
