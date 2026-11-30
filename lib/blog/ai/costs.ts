import "server-only";
import { AiError } from "@/lib/blog/ai/provider";

type DayBucket = {
  day: string;
  count: number;
  lastAt: number;
  estimatedUsd: number;
};

const buckets = new Map<string, DayBucket>();

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function numEnv(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function getAiLimits() {
  return {
    dailyPostLimit: numEnv("AI_DAILY_POST_LIMIT", 3),
    researchQueryBudget: numEnv("AI_RESEARCH_QUERY_BUDGET", 8),
    maxGenerationCostUsd: numEnv("AI_MAX_GENERATION_COST_USD", 2),
    cooldownSeconds: numEnv("AI_GENERATION_COOLDOWN_SECONDS", 30),
  };
}

function bucket(key: string): DayBucket {
  const day = today();
  const existing = buckets.get(key);
  if (!existing || existing.day !== day) {
    const fresh = { day, count: 0, lastAt: 0, estimatedUsd: 0 };
    buckets.set(key, fresh);
    return fresh;
  }
  return existing;
}

/** Throws AiError when daily/cooldown/cost caps would be exceeded. */
export function assertGenerationAllowed(identityKey = "admin"): void {
  const limits = getAiLimits();
  const b = bucket(identityKey);
  const now = Date.now();
  if (b.lastAt && now - b.lastAt < limits.cooldownSeconds * 1000) {
    const wait = Math.ceil((limits.cooldownSeconds * 1000 - (now - b.lastAt)) / 1000);
    throw new AiError(`Please wait ${wait}s before generating again (cooldown).`);
  }
  if (b.count >= limits.dailyPostLimit) {
    throw new AiError(`Daily AI generation limit reached (${limits.dailyPostLimit}). Try again tomorrow.`);
  }
  if (b.estimatedUsd >= limits.maxGenerationCostUsd) {
    throw new AiError(`Estimated AI spend for today has reached the configured cap.`);
  }
}

export function recordGenerationStart(identityKey = "admin"): void {
  const b = bucket(identityKey);
  b.count += 1;
  b.lastAt = Date.now();
}

export function recordEstimatedCost(identityKey: string, usd: number): void {
  const b = bucket(identityKey);
  b.estimatedUsd += Math.max(0, usd);
}

/** Rough token cost estimate when usage metadata is present. */
export function estimateGeminiUsd(usage: unknown): number {
  if (!usage || typeof usage !== "object") return 0.02;
  const u = usage as Record<string, number>;
  const inTok = Number(u.promptTokenCount ?? 0);
  const outTok = Number(u.candidatesTokenCount ?? 0);
  // Conservative generic estimate; not billed truth.
  return (inTok / 1_000_000) * 0.15 + (outTok / 1_000_000) * 0.6 || 0.02;
}
