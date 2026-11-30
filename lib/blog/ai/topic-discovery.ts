import "server-only";
import { callGemini, parseJsonFromModel } from "@/lib/blog/ai/gemini";
import { TOPIC_DISCOVERY_SYSTEM_PROMPT } from "@/lib/blog/ai/prompts";
import { TopicCandidateSchema } from "@/lib/blog/ai/schemas";
import { z } from "zod";

const CandidatesSchema = z.array(TopicCandidateSchema).min(1).max(8);

export type TopicCandidate = z.infer<typeof TopicCandidateSchema>;

/** When topic is blank, ask the model for scored candidates excluding existing titles. */
export async function discoverTopics(existingTitles: string[]): Promise<{
  candidates: TopicCandidate[];
  selected: TopicCandidate;
  model: string;
}> {
  const already = existingTitles.length
    ? `Existing article titles (do not repeat):\n${existingTitles.map((t) => `- ${t}`).join("\n")}`
    : "No existing titles.";
  const user = `${already}

Propose 5 strong topic candidates for founders and operations leaders.
Prefer AI agents, automation, RAG, cloud efficiency, internal tools, DevOps, integrations, AI governance.
Return a JSON array only.`;

  const result = await callGemini({
    role: "research",
    system: TOPIC_DISCOVERY_SYSTEM_PROMPT,
    user,
    temperature: 0.4,
    maxOutputTokens: 4096,
    responseSchema: null,
  });

  const raw = parseJsonFromModel(result.text);
  const parsed = CandidatesSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("Topic discovery returned an unexpected shape.");
  }
  const candidates = [...parsed.data].sort((a, b) => b.finalScore - a.finalScore);
  const selected = candidates.find((c) => !c.rejectReason) ?? candidates[0];
  return { candidates, selected, model: result.model };
}
