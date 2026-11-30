import "server-only";
import { callGemini, parseJsonFromModel } from "@/lib/blog/ai/gemini";
import { IMAGE_ART_DIRECTOR_SYSTEM_PROMPT } from "@/lib/blog/ai/prompts";
import { ArtDirectorSchema, type ArtDirectorResult } from "@/lib/blog/ai/schemas";
import { AiError } from "@/lib/blog/ai/provider";

const ART_SCHEMA = {
  type: "OBJECT",
  properties: {
    concept: { type: "STRING" },
    mainSubject: { type: "STRING" },
    supportingElements: { type: "ARRAY", items: { type: "STRING" } },
    composition: { type: "STRING" },
    visualMetaphor: { type: "STRING" },
    businessMeaning: { type: "STRING" },
    generatedImagePrompt: { type: "STRING" },
    negativeGuidance: { type: "ARRAY", items: { type: "STRING" } },
    recommendedRenderer: { type: "STRING", enum: ["flux", "diagram"] },
    diagramReason: { type: "STRING" },
    altText: { type: "STRING" },
  },
  required: [
    "concept",
    "mainSubject",
    "composition",
    "visualMetaphor",
    "businessMeaning",
    "generatedImagePrompt",
    "recommendedRenderer",
    "altText",
  ],
};

/** Hard anti-text + brand look — Flux Schnell often invents letters unless this is loud and early. */
export const BRAND_COVER_STYLE =
  "Editorial 3D product-illustration style, soft studio lighting, off-white background, crimson #8B1A1A and slate grey only, clean geometry, generous negative space, shallow depth of field, sophisticated business technology metaphor. CRITICAL RULES: no text, no letters, no words, no numbers, no typography, no logos, no watermarks, no UI labels, no documents with writing, blank surfaces only.";

const NO_TEXT_PREFIX =
  "Text-free cover image. Absolutely no letters, words, numbers, logos or watermarks anywhere.";

/** Topic-aware fallback metaphors when the model returns a vague prompt. */
export function metaphorFromTopic(title: string, excerpt = ""): string {
  const blob = `${title} ${excerpt}`.toLowerCase();

  if (/(workload|job|role|automation).*(shift|change|reduc)/.test(blob) || /workload shift/.test(blob)) {
    return (
      "Wide editorial scene: left side shows a chaotic pile of identical grey task blocks overflowing a desk tray; " +
      "right side shows the same blocks lined into a calm flowing rail with one crimson approval gate and a clear open path ahead; " +
      "a simple human silhouette leans from repetitive sorting toward strategic oversight; transformation of work, not disappearance of work"
    );
  }
  if (/workflow/.test(blob) && /agent/.test(blob)) {
    return (
      "Split composition: left a straight crimson conveyor rail of connected nodes (workflow); " +
      "right a decision hub with branching routes and a checkpoint ring (agent); " +
      "same materials, clear architectural contrast, no screens with writing"
    );
  }
  if (/rag|retrieval|knowledge|document/.test(blob)) {
    return (
      "Trusted archive metaphor: floating translucent panels organized into a clean library shelf feeding a central slate query prism; " +
      "selective crimson highlight on the verified panel; blank faces, no readable writing"
    );
  }
  if (/security|threat|breach|auth/.test(blob)) {
    return (
      "Layered shield geometry protecting a small slate core system; outer rings broken in places, inner ring intact with crimson signal; " +
      "calm defensive architecture, not hacker clichés"
    );
  }
  if (/cloud|platform|infra|devops/.test(blob)) {
    return (
      "Stacked translucent platform layers with clean pipes connecting services; " +
      "one crimson health node glowing softly; isometric infrastructure, airy negative space"
    );
  }
  if (/mobile|app/.test(blob)) {
    return (
      "Sleek blank device frame casting a soft shadow beside modular feature blocks assembling into a product; " +
      "crimson accent on the active module; no on-screen text"
    );
  }

  return (
    `Concrete business metaphor for “${title.slice(0, 80)}”: one clear physical object transforming into a cleaner system, ` +
    "crimson accent on the decisive element, slate supporting forms, wide composition, blank surfaces"
  );
}

export function composeFluxCoverPrompt(input: {
  subject: string;
  title: string;
  excerpt?: string;
  negatives?: string[];
}): string {
  const subject = input.subject.trim() || metaphorFromTopic(input.title, input.excerpt);
  const extras = [
    NO_TEXT_PREFIX,
    subject,
    `Article idea: ${input.title}.`,
    input.excerpt ? `Context: ${input.excerpt.slice(0, 180)}.` : "",
    BRAND_COVER_STYLE,
    "Avoid: robots, glowing brains, neon cyberpunk, stock handshakes, cluttered dashboards, illegible UI, random letters, monograms, brands",
    ...(input.negatives || []).map((n) => `Avoid: ${n}`),
  ]
    .filter(Boolean)
    .join(" ");
  return extras.slice(0, 2000);
}

/** Designs the cover concept from article context. Custom prompt stays primary when provided. */
export async function designCover(input: {
  title: string;
  excerpt: string;
  coverConcept?: string;
  imagePrompt?: string;
  keyTakeaways?: string[];
  customPrompt?: string;
  preference?: string;
}): Promise<{ art: ArtDirectorResult; model: string; fluxPrompt: string }> {
  const fallbackMetaphor = metaphorFromTopic(input.title, input.excerpt);
  const user = [
    "Design ONE cover visual that makes the article idea obvious in two seconds.",
    "generatedImagePrompt must describe a concrete physical/editorial scene (objects, spatial relationship, transformation).",
    "Never ask for text, letters, logos, captions, or labelled UI in the image.",
    `Title: ${input.title}`,
    `Excerpt: ${input.excerpt}`,
    `Fallback metaphor if unsure: ${fallbackMetaphor}`,
    input.coverConcept ? `Existing concept: ${input.coverConcept}` : "",
    input.imagePrompt ? `Existing image prompt: ${input.imagePrompt}` : "",
    input.keyTakeaways?.length ? `Key takeaways: ${input.keyTakeaways.join("; ")}` : "",
    input.customPrompt
      ? `CUSTOM USER PROMPT (primary creative instruction — preserve intent, still no text in image): ${input.customPrompt}`
      : "",
    input.preference ? `Cover preference: ${input.preference}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  let art: ArtDirectorResult;
  let model = "fallback";
  try {
    const result = await callGemini({
      role: "writer",
      system: IMAGE_ART_DIRECTOR_SYSTEM_PROMPT,
      user,
      temperature: 0.35,
      responseSchema: ART_SCHEMA,
      maxOutputTokens: 2048,
    });
    const parsed = ArtDirectorSchema.safeParse(parseJsonFromModel(result.text));
    if (!parsed.success) throw new AiError("Art director returned an invalid concept.");
    art = parsed.data;
    model = result.model;
  } catch {
    art = {
      concept: fallbackMetaphor,
      mainSubject: input.title,
      supportingElements: [],
      composition: "Wide editorial 16:9 scene with clear left-to-right transformation",
      visualMetaphor: fallbackMetaphor,
      businessMeaning: input.excerpt || input.title,
      generatedImagePrompt: fallbackMetaphor,
      negativeGuidance: ["text", "letters", "logos", "watermarks", "robots", "neon"],
      recommendedRenderer: "flux",
      altText: `Editorial illustration for ${input.title}`,
    };
  }

  const subject = input.customPrompt?.trim()
    ? `${input.customPrompt.trim()}. Scene direction: ${art.generatedImagePrompt || fallbackMetaphor}`
    : art.generatedImagePrompt?.trim() || fallbackMetaphor;

  const fluxPrompt = composeFluxCoverPrompt({
    subject,
    title: input.title,
    excerpt: input.excerpt,
    negatives: art.negativeGuidance,
  });

  return { art, model, fluxPrompt };
}
