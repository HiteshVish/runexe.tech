import { z } from "zod";
import { BLOG_CATEGORIES } from "@/lib/blog/types";

const optionalHttpUrl = z.preprocess((value) => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}, z.string().url().optional());

export const SourceRecordSchema = z.object({
  id: z.string().min(1),
  url: optionalHttpUrl,
  title: z.string().min(1),
  publisher: z.string().min(1),
  publishedAt: z.string().optional(),
  updatedAt: z.string().optional(),
  retrievedAt: z.string().min(1),
  sourceType: z.string().min(1),
  authorityLevel: z.enum(["primary", "secondary", "tertiary"]),
  summary: z.string().min(1),
  factualClaims: z.array(z.string()).default([]),
  conflictsWithOtherSources: z.boolean().optional(),
  notes: z.string().optional(),
});

export const ResearchBriefSchema = z.object({
  researchStatus: z.enum(["verified", "partial", "unavailable"]),
  topic: z.string().min(1),
  canonicalTopic: z.string().min(1),
  readerProblem: z.string().min(1),
  primaryAudience: z.string().min(1),
  whyNow: z.string().min(1),
  searchIntent: z.enum(["informational", "commercial-investigation", "implementation", "comparison"]),
  plainEnglishDefinition: z.string().min(1),
  keyQuestions: z.array(z.string()).default([]),
  verifiedFacts: z
    .array(
      z.object({
        claim: z.string(),
        sourceIds: z.array(z.string()),
        confidence: z.enum(["high", "medium"]),
        asOfDate: z.string().optional(),
      }),
    )
    .default([]),
  disputedOrUncertainClaims: z
    .array(
      z.object({
        claim: z.string(),
        explanation: z.string(),
        sourceIds: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  terminology: z
    .array(
      z.object({
        term: z.string(),
        simpleDefinition: z.string(),
        optionalAnalogy: z.string().optional(),
      }),
    )
    .default([]),
  readerDecisions: z.array(z.string()).default([]),
  practicalUseCases: z.array(z.string()).default([]),
  nonUseCases: z.array(z.string()).default([]),
  implementationSteps: z.array(z.string()).default([]),
  risksAndTradeoffs: z.array(z.string()).default([]),
  indiaConsiderations: z.array(z.string()).optional(),
  globalConsiderations: z.array(z.string()).optional(),
  runexeRelevance: z.object({
    relevant: z.boolean(),
    verifiedCapabilities: z.array(z.string()).default([]),
    reason: z.string(),
  }),
  suggestedInternalLinks: z
    .array(
      z.object({
        url: z.string(),
        reason: z.string(),
        verified: z.boolean().optional(),
      }),
    )
    .default([]),
  sources: z.array(SourceRecordSchema).default([]),
  researchQueries: z.array(z.string()).default([]),
  researchedAt: z.string().min(1),
});

export type ResearchBrief = z.infer<typeof ResearchBriefSchema>;

export const WriterBlockSchema = z.object({
  type: z.enum(["p", "quote", "list", "steps"]),
  text: z.string().optional(),
  cite: z.string().optional(),
  items: z
    .array(
      z.object({
        label: z.string().optional(),
        title: z.string().optional(),
        text: z.string(),
        lead: z.string().optional(),
      }),
    )
    .optional(),
});

export const WriterArticleSchema = z.object({
  title: z.string().min(1).max(120),
  excerpt: z.string().min(1).max(320),
  category: z.string().refine((c) => (BLOG_CATEGORIES as readonly string[]).includes(c)),
  intro: z.string().min(1),
  primaryKeyword: z.string().optional(),
  secondaryTerms: z.array(z.string()).optional(),
  audience: z.string().optional(),
  searchIntent: z.enum(["informational", "commercial-investigation", "implementation", "comparison"]).optional(),
  seoTitle: z.string().optional(),
  metaDescription: z.string().optional(),
  sections: z
    .array(
      z.object({
        title: z.string().min(1),
        blocks: z.array(WriterBlockSchema).min(1),
      }),
    )
    .min(3),
  keyTakeaways: z.array(z.string()).optional(),
  practicalChecklist: z.array(z.string()).optional(),
  coverAlt: z.string().min(1),
  imagePrompt: z.string().min(1),
  coverConcept: z.string().optional(),
  visualType: z.enum(["editorial-concept", "before-after", "workflow", "metaphor"]).optional(),
  cta: z
    .object({
      enabled: z.boolean(),
      text: z.string().optional(),
      url: z.string().optional(),
      capability: z.string().optional(),
    })
    .optional(),
  diagram: z
    .object({
      title: z.string(),
      type: z.enum(["flow", "comparison", "before-after"]),
      nodes: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
      edges: z.array(z.tuple([z.string(), z.string()])).default([]),
      placementAfterSection: z.string().optional(),
      purpose: z.string().optional(),
      alt: z.string().optional(),
    })
    .optional(),
});

export type WriterArticle = z.infer<typeof WriterArticleSchema>;

export const FactCheckResultSchema = z.object({
  pass: z.boolean(),
  score: z.number().min(0).max(100),
  factualScore: z.number().min(0).max(100),
  usefulnessScore: z.number().min(0).max(100),
  clarityScore: z.number().min(0).max(100),
  originalityScore: z.number().min(0).max(100),
  seoQualityScore: z.number().min(0).max(100),
  runexeIntegrityScore: z.number().min(0).max(100),
  issues: z
    .array(
      z.object({
        severity: z.enum(["blocker", "major", "minor"]),
        code: z.string(),
        text: z.string(),
        suggestedFix: z.string(),
      }),
    )
    .default([]),
  unsupportedClaims: z.array(z.string()).default([]),
  requiredRewrites: z.array(z.string()).default([]),
});

export type FactCheckResult = z.infer<typeof FactCheckResultSchema>;

export const ArtDirectorSchema = z.object({
  concept: z.string().min(1),
  mainSubject: z.string().min(1),
  supportingElements: z.array(z.string()).default([]),
  composition: z.string().min(1),
  visualMetaphor: z.string().min(1),
  businessMeaning: z.string().min(1),
  generatedImagePrompt: z.string().min(1),
  negativeGuidance: z.array(z.string()).default([]),
  recommendedRenderer: z.enum(["flux", "diagram"]),
  diagramReason: z.string().optional(),
  altText: z.string().min(1),
});

export type ArtDirectorResult = z.infer<typeof ArtDirectorSchema>;

export const TopicCandidateSchema = z.object({
  topic: z.string(),
  angle: z.string(),
  relevanceScore: z.number(),
  freshnessScore: z.number(),
  evidenceScore: z.number(),
  businessUtilityScore: z.number(),
  differentiationScore: z.number(),
  runexeFitScore: z.number(),
  finalScore: z.number(),
  rejectReason: z.string().optional(),
});

export type GenerationRequest = {
  topic?: string;
  angle?: string;
  targetAudience?: string;
  region?: string;
  requestedBy: "admin" | "contributor" | "system";
  customCoverPrompt?: string;
  researchDepth?: "standard" | "deep";
  coverPreference?: "auto" | "editorial-concept" | "workflow" | "before-after" | "custom";
  allowWithoutResearch?: boolean;
  generationId: string;
};
