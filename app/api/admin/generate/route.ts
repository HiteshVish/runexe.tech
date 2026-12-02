import { NextResponse } from "next/server";
import { AiError, aiConfigError } from "@/lib/blog/ai/provider";
import { runEditorialPipeline } from "@/lib/blog/ai/orchestrator";

// Research + write + fact-check + image can exceed a minute.
export const maxDuration = 300;

const MAX_TOPIC_LENGTH = 300;

function failurePayload(err: unknown, fallback: string) {
  if (err instanceof AiError) {
    return {
      error: err.message,
      code: err.code || "AI_ERROR",
      canRetryWithoutResearch: err.code === "RESEARCH_UNAVAILABLE" || err.details?.canRetryWithoutResearch === true,
      details: err.details,
    };
  }
  console.error("[blog-ai]", err);
  return { error: fallback, code: "UNKNOWN", canRetryWithoutResearch: false };
}

/** Research-first editorial pipeline. Always saves a draft; never publishes. */
export async function POST(request: Request) {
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
      },
      { status: 201 },
    );
  } catch (err) {
    const payload = failurePayload(err, "The article could not be generated. Try again.");
    const status = payload.code === "RATE_LIMIT" ? 429 : payload.code === "CONFIG" ? 503 : 502;
    return NextResponse.json(payload, { status });
  }
}
