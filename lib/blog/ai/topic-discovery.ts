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

The editor left the topic blank.
Propose 5 current AI or business topics a founder can act on.
Prefer one timely trend in AI agents, automation, operations, or software delivery.
Put the search query and the question people ask an assistant in angle.
Use freshnessScore for how current it is and businessUtilityScore for whether a founder can act.
Do not repeat an existing title. Do not invent statistics.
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
