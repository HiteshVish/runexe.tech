/**
 * Compatibility façade for the editorial AI pipeline.
 * Prefer importing from lib/blog/ai/* for new code.
 */
import "server-only";

export { AiError, aiConfigError } from "@/lib/blog/ai/provider";
export { generateCover, type GeneratedCover } from "@/lib/blog/ai/cover";
export { runEditorialPipeline as generateEditorialDraft } from "@/lib/blog/ai/orchestrator";

// Legacy single-pass helpers kept for any external imports / cover regen paths.
export { generateCover as generateCoverImage } from "@/lib/blog/ai/cover";
