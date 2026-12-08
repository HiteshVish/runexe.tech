import "server-only";
import { randomUUID } from "crypto";
import { designCover } from "@/lib/blog/ai/art-director";
import { assertGenerationAllowed, estimateGeminiUsd, recordEstimatedCost, recordGenerationStart } from "@/lib/blog/ai/costs";
import { buildBlogImagePrompt } from "@/lib/blog/ai/blog-image-prompt";
import { generateCover } from "@/lib/blog/ai/cover";
import { checkSemanticDuplicate } from "@/lib/blog/ai/duplicate-check";
import { factCheckWithRewrites } from "@/lib/blog/ai/fact-check";
import { AiError, aiConfigError, logGeneration } from "@/lib/blog/ai/provider";
import { assertResearchAllowsWrite, runResearch } from "@/lib/blog/ai/research";
import type { GenerationRequest } from "@/lib/blog/ai/schemas";
import { discoverTopics } from "@/lib/blog/ai/topic-discovery";
import { writeArticle, writerArticleToDraftFields } from "@/lib/blog/ai/writer";
import {
  getBlogDb,
  insertGenerationRun,
  insertPost,
  queryAllPosts,
  queryPostBySlug,
  updateGenerationRun,
  withBlogMutation,
} from "@/lib/blog/db";
import { deleteCoverFile, saveCover } from "@/lib/blog/media";
import { StorageError } from "@/lib/blog/storage-error";
import type { BlogPost } from "@/lib/blog/types";
import { parseBlogPost, slugifyTitle } from "@/lib/blog/validate";

export const AI_GENERATION_VERSION = "editorial-v1";
const PLACEHOLDER_COVER = "/assets/runexe-logo.png";

function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export type GenerateInput = {
  topic?: string;
  angle?: string;
  targetAudience?: string;
  region?: string;
  customCoverPrompt?: string;
  researchDepth?: "standard" | "deep";
  coverPreference?: "auto" | "editorial-concept" | "workflow" | "before-after" | "custom";
  allowWithoutResearch?: boolean;
};

export type GenerateOutput = {
  slug: string;
  /** Full draft — used by the browser handoff when serverless DB instances diverge. */
  post: BlogPost;
  generationId: string;
  warning?: string;
  researchStatus?: string;
  qualityStatus?: string;
  qualityScore?: number;
  warnings: string[];
  closestDuplicate?: { slug: string; title: string; similarity: number } | null;
  models?: { research?: string; writer?: string; editor?: string; image?: string };
  image?: { width?: number; height?: number };
  /** Same cover bytes, so a new browser tab can show the hero without the server file. */
  coverDataUrl?: string;
};

/** Full research → write → fact-check → visuals pipeline. Always saves a draft when article text succeeds. */
export async function runEditorialPipeline(input: GenerateInput): Promise<GenerateOutput> {
  const configError = aiConfigError();
  if (configError) throw new AiError(configError);

  assertGenerationAllowed("admin");
  recordGenerationStart("admin");

  const generationId = randomUUID();
  const request: GenerationRequest = {
    topic: input.topic?.trim() || undefined,
    angle: input.angle?.trim() || undefined,
    targetAudience: input.targetAudience?.trim() || undefined,
    region: input.region?.trim() || undefined,
    customCoverPrompt: input.customCoverPrompt?.trim() || undefined,
    researchDepth: input.researchDepth ?? "standard",
    coverPreference: input.coverPreference ?? "auto",
    allowWithoutResearch: Boolean(input.allowWithoutResearch),
    requestedBy: "admin",
    generationId,
  };

  const warnings: string[] = [];
  const models: GenerateOutput["models"] = {};
  let estimatedCost = 0;

  await withBlogMutation((db) => {
    insertGenerationRun(db, {
      id: generationId,
      requestedTopic: request.topic,
      status: "running",
      stage: "normalise",
      requestJson: request,
    });
  });

  const t0 = Date.now();
  try {
    const db = await getBlogDb();
    const existing = queryAllPosts(db);

    // Stage: duplicate + topic
    let topic = request.topic || "";
    let selectedAngle = request.angle;
    if (!topic) {
      const discovered = await discoverTopics(existing.map((p) => p.title));
      topic = discovered.selected.topic;
      selectedAngle = selectedAngle || discovered.selected.angle;
      models.research = discovered.model;
      await withBlogMutation((d) =>
        updateGenerationRun(d, generationId, { stage: "topic_discovery", selectedTopic: topic, modelResearch: discovered.model }),
      );
    }

    const dup = checkSemanticDuplicate(topic, existing);
    if (dup.isDuplicate && dup.closest) {
      if (!selectedAngle) {
        throw new AiError(
          `This topic is too similar to “${dup.closest.title}” (${Math.round(dup.closest.similarity * 100)}% overlap). Provide a distinct angle or edit that post instead.`,
        );
      }
      warnings.push(
        `Near-duplicate of “${dup.closest.title}” (${Math.round(dup.closest.similarity * 100)}%). Continuing with your supplied angle.`,
      );
    }

    // Stage: research
    await withBlogMutation((d) => updateGenerationRun(d, generationId, { stage: "research", selectedTopic: topic }));
    const research = await runResearch({
      topic,
      angle: selectedAngle,
      audience: request.targetAudience,
      region: request.region,
      depth: request.researchDepth,
    });
    models.research = research.model;
    warnings.push(...research.warnings);
    estimatedCost += 0.05;
    await withBlogMutation((d) =>
      updateGenerationRun(d, generationId, {
        stage: "brief",
        modelResearch: research.model,
        briefJson: research.brief,
        warnings,
      }),
    );

    const allow = assertResearchAllowsWrite(research.brief, Boolean(request.allowWithoutResearch));
    if (!allow.ok) {
      await withBlogMutation((d) =>
        updateGenerationRun(d, generationId, {
          status: "failed",
          stage: "research",
          errorCode: allow.code,
          errorMessage: allow.error,
          finishedAt: new Date().toISOString(),
        }),
      );
      throw new AiError(allow.error, {
        code: allow.code,
        details: { canRetryWithoutResearch: true, researchWarnings: research.warnings },
      });
    }
    if (research.brief.researchStatus === "unavailable") {
      warnings.push("Draft created without current research. Do not publish date-sensitive claims without review.");
    } else if (research.brief.researchStatus === "partial") {
      warnings.push("Research is partial — verify important claims before publishing.");
    }

    // Stage: write
    await withBlogMutation((d) => updateGenerationRun(d, generationId, { stage: "writing" }));
    const written = await writeArticle(research.brief);
    models.writer = written.model;
    estimatedCost += estimateGeminiUsd(written.usage);

    // Stage: fact-check
    await withBlogMutation((d) => updateGenerationRun(d, generationId, { stage: "fact_check", modelWriter: written.model }));
    const checked = await factCheckWithRewrites(written.article, research.brief);
    models.editor = checked.model;
    estimatedCost += 0.03 * (1 + checked.rewrites);

    const qualityStatus: BlogPost["qualityStatus"] = checked.factCheck.pass ? "passed" : "warning";
    if (!checked.factCheck.pass) {
      warnings.push("Fact checker did not pass. Draft saved with warnings — review before publishing.");
      for (const issue of checked.factCheck.issues.filter((i) => i.severity === "blocker").slice(0, 5)) {
        warnings.push(`${issue.code}: ${issue.text}`);
      }
    }

    const fields = writerArticleToDraftFields(checked.article, research.brief);

    // Stage: visuals
    await withBlogMutation((d) =>
      updateGenerationRun(d, generationId, {
        stage: "visuals",
        modelEditor: checked.model,
        qualityJson: checked.factCheck,
      }),
    );

    const taken = new Set(existing.map((p) => p.slug));
    const base = slugifyTitle(fields.title) || "ai-draft";
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

    let cover = PLACEHOLDER_COVER;
    let coverDataUrl: string | undefined;
    let coverMeta: BlogPost["coverMeta"];
    let imageOut: GenerateOutput["image"];
    try {
      const art = await designCover({
        title: fields.title,
        excerpt: fields.excerpt,
        coverConcept: fields.coverConcept,
        imagePrompt: fields.imagePrompt,
        customPrompt: request.customCoverPrompt,
        preference: request.coverPreference,
      });
      const imagePrompt = buildBlogImagePrompt({
        title: fields.title,
        category: fields.category,
        excerpt: fields.excerpt,
        headings: fields.sections.map((section) => section.title),
        keywords: [fields.primaryKeyword, fields.coverConcept].filter((item): item is string => Boolean(item)),
        customPrompt: request.customCoverPrompt,
      });
      const image = await generateCover(imagePrompt);
      cover = await saveCover(slug, image.bytes, image.ext);
      const mime = image.ext === "jpg" ? "image/jpeg" : `image/${image.ext}`;
      coverDataUrl = `data:${mime};base64,${image.bytes.toString("base64")}`;
      coverMeta = {
        width: image.width,
        height: image.height,
        sourceWidth: image.sourceWidth,
        sourceHeight: image.sourceHeight,
        model: image.model,
        steps: image.steps,
        prompt: imagePrompt.slice(0, 500),
        generatedAt: new Date().toISOString(),
      };
      models.image = image.model;
      imageOut = { width: image.width, height: image.height };
      if (!fields.coverConcept) fields.coverConcept = art.art.concept;
      if (art.art.altText) fields.coverAlt = art.art.altText;
    } catch (err) {
      const message =
        err instanceof AiError || err instanceof StorageError
          ? err.message
          : "The cover image could not be generated.";
      warnings.push(message);
    }

    const draft: BlogPost = {
      status: "draft",
      slug,
      title: fields.title,
      excerpt: fields.excerpt,
      category: fields.category,
      date: todayIso(),
      readMinutes: fields.readMinutes,
      popularity: 50,
      cover,
      coverAlt: fields.coverAlt,
      author: "RunExe Editorial Team",
      intro: fields.intro,
      sections: fields.sections,
      references: fields.references,
      seoTitle: fields.seoTitle,
      metaDescription: fields.metaDescription,
      primaryKeyword: fields.primaryKeyword,
      searchIntent: fields.searchIntent,
      canonicalTopic: fields.canonicalTopic,
      topicFingerprint: dup.fingerprint,
      researchStatus: research.brief.researchStatus,
      researchedAt: research.brief.researchedAt,
      researchJson: research.brief,
      sourcesJson: research.brief.sources,
      internalLinks: fields.internalLinks,
      imagePrompt: fields.imagePrompt,
      coverConcept: fields.coverConcept,
      visualType: fields.visualType,
      qualityStatus,
      qualityScore: checked.factCheck.score,
      generationWarnings: warnings,
      aiGenerationVersion: AI_GENERATION_VERSION,
      aiGenerated: true,
      lastFactCheckedAt: new Date().toISOString(),
      educationalVisuals: fields.educationalVisuals,
      coverMeta,
    };

    const parsed = parseBlogPost(draft);
    if (!parsed.ok) {
      await deleteCoverFile(cover);
      throw new AiError(`The AI reply did not pass validation. ${parsed.errors.slice(0, 3).join("; ")}`);
    }

    await withBlogMutation((database) => {
      if (queryPostBySlug(database, slug)) throw new Error(`slug ${slug} was taken during generation`);
      insertPost(database, parsed.post);
      updateGenerationRun(database, generationId, {
        postSlug: slug,
        status: "draft_ready",
        stage: "saved",
        finishedAt: new Date().toISOString(),
        warnings,
        estimatedCost,
        imageModel: models.image,
      });
    });

    recordEstimatedCost("admin", estimatedCost);
    logGeneration({
      generationId,
      stage: "saved",
      durationMs: Date.now() - t0,
      success: true,
      provider: "pipeline",
      model: models.writer,
    });

    return {
      slug,
      post: parsed.post,
      generationId,
      warning: warnings[0],
      researchStatus: research.brief.researchStatus,
      qualityStatus,
      qualityScore: checked.factCheck.score,
      warnings,
      closestDuplicate: dup.closest,
      models,
      image: imageOut,
      coverDataUrl,
    };
  } catch (err) {
    const message = err instanceof AiError ? err.message : "Generation failed.";
    const code = err instanceof AiError ? err.code || "AI_ERROR" : "UNKNOWN";
    await withBlogMutation((d) =>
      updateGenerationRun(d, generationId, {
        status: "failed",
        errorCode: code,
        errorMessage: message,
        finishedAt: new Date().toISOString(),
        warnings,
      }),
    ).catch(() => undefined);
    logGeneration({
      generationId,
      stage: "failed",
      durationMs: Date.now() - t0,
      success: false,
      provider: "pipeline",
      errorCode: code,
    });
    throw err instanceof AiError ? err : new AiError(message, { code });
  }
}
