import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/blog/admin-guard";
import { AiError, aiConfigError } from "@/lib/blog/ai/provider";
import { runEditorialPipeline } from "@/lib/blog/ai/orchestrator";
import { upsertPost, withBlogMutation } from "@/lib/blog/db";
import { StorageError } from "@/lib/blog/storage-error";
import type { BlogPost } from "@/lib/blog/types";
import { e2eMocksEnabled } from "@/lib/e2e/mode";
import { logError, errorName, errorText } from "@/lib/log/log";

// Research + write + fact-check + image can exceed a minute.
export const maxDuration = 300;

const MAX_TOPIC_LENGTH = 300;

function failurePayload(err: unknown, fallback: string) {
  if (err instanceof StorageError) {
    return { error: err.message, code: "STORAGE", canRetryWithoutResearch: false };
  }
  if (err instanceof AiError) {
    return {
      error: err.message,
      code: err.code || "AI_ERROR",
      canRetryWithoutResearch: err.code === "RESEARCH_UNAVAILABLE" || err.details?.canRetryWithoutResearch === true,
      details: err.details,
    };
  }
  logError({ scope: "blog-ai", name: errorName(err), message: errorText(err) });
  return { error: fallback, code: "UNKNOWN", canRetryWithoutResearch: false };
}

async function e2eDraft(topic: string): Promise<NextResponse> {
  const slug = `e2e-draft-${Date.now()}`;
  const post: BlogPost = {
    status: "draft",
    slug,
    title: topic || "E2E mocked draft",
    excerpt: "Created by the local end-to-end mock. No model was called.",
    category: "Technology News",
    date: new Date().toISOString().slice(0, 10),
    readMinutes: 3,
    popularity: 1,
    cover: "/assets/logo-trimmed.webp",
    coverAlt: "RunExe Technology",
    author: "RunExe",
    intro: "This draft exists so the admin flow can be tested without Gemini or Cloudflare.",
    sections: [{ id: "overview", title: "Overview", blocks: [{ type: "p", text: "Mocked article body." }] }],
    aiGenerated: true,
    researchStatus: "partial",
    qualityStatus: "passed",
    qualityScore: 1,
    generationWarnings: ["Mocked provider. Gemini was not called."],
  };
  await withBlogMutation((db) => {
    upsertPost(db, post);
  });
  return NextResponse.json(
    {
      slug,
      post,
      generationId: "e2e",
      researchStatus: post.researchStatus,
      qualityStatus: post.qualityStatus,
      qualityScore: post.qualityScore,
      warnings: post.generationWarnings,
    },
    { status: 201 },
  );
}

/** Research-first editorial pipeline. Always saves a draft; never publishes. */
export async function POST(request: Request) {
  const gate = await requireAdmin(request);
  if (!gate.ok) return gate.response;
  if (e2eMocksEnabled()) {
    let topic = "";
    try {
      const body = (await request.json()) as { topic?: unknown };
      topic = typeof body.topic === "string" ? body.topic.replace(/\s+/g, " ").trim().slice(0, 120) : "";
    } catch {
      topic = "";
    }
    return e2eDraft(topic);
  }
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    // Empty body: discover a topic.
  }

  const topic =
    typeof body.topic === "string" ? body.topic.replace(/\s+/g, " ").trim().slice(0, MAX_TOPIC_LENGTH) : "";
  const angle = typeof body.angle === "string" ? body.angle.replace(/\s+/g, " ").trim().slice(0, 300) : undefined;
  const targetAudience =
    typeof body.targetAudience === "string" ? body.targetAudience.replace(/\s+/g, " ").trim().slice(0, 200) : undefined;
  const region = typeof body.region === "string" ? body.region.replace(/\s+/g, " ").trim().slice(0, 80) : undefined;
  const customCoverPrompt =
    typeof body.customCoverPrompt === "string"
      ? body.customCoverPrompt.replace(/\s+/g, " ").trim().slice(0, 800)
      : undefined;
  const researchDepth = body.researchDepth === "deep" ? "deep" : "standard";
  const coverPreference =
    body.coverPreference === "editorial-concept" ||
    body.coverPreference === "workflow" ||
    body.coverPreference === "before-after" ||
    body.coverPreference === "custom"
      ? body.coverPreference
      : "auto";
  const allowWithoutResearch = body.allowWithoutResearch === true;

  const configError = aiConfigError();
  if (configError) {
    return NextResponse.json({ error: configError, code: "CONFIG", canRetryWithoutResearch: false }, { status: 503 });
  }

  try {
    const result = await runEditorialPipeline({
      topic: topic || undefined,
      angle,
      targetAudience,
      region,
      customCoverPrompt,
      researchDepth,
      coverPreference,
      allowWithoutResearch,
    });
    return NextResponse.json(
      {
        slug: result.slug,
        post: result.post,
        generationId: result.generationId,
        warning: result.warning,
        researchStatus: result.researchStatus,
        qualityStatus: result.qualityStatus,
        qualityScore: result.qualityScore,
        warnings: result.warnings,
        closestDuplicate: result.closestDuplicate,
        models: result.models,
        image: result.image,
        coverDataUrl: result.coverDataUrl,
      },
      { status: 201 },
    );
  } catch (err) {
    const payload = failurePayload(err, "The article could not be generated. Try again.");
    const status = payload.code === "RATE_LIMIT" ? 429 : payload.code === "CONFIG" || payload.code === "STORAGE" ? 503 : 502;
    return NextResponse.json(payload, { status });
  }
}
