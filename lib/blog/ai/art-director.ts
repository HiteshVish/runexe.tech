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

/** Hard anti-text rule, then a cinematic 3D look. Flux Schnell invents letters unless the ban comes first. */
export const BRAND_COVER_STYLE =
  "Photorealistic 3D render, ultra detailed, 4k, cinematic lighting, volumetric light, rich materials, sharp focus, depth, film still quality, dramatic color, wide 16:9 composition. CRITICAL RULES: no text, no letters, no words, no numbers, no typography, no logos, no watermarks, no UI labels, no documents with writing, blank surfaces only.";

const NO_TEXT_PREFIX =
  "Text-free cover image. Absolutely no letters, words, numbers, logos or watermarks anywhere.";

/** Topic-aware fallback metaphors when the model returns a vague prompt. */
export function metaphorFromTopic(title: string, excerpt = ""): string {
  const blob = `${title} ${excerpt}`.toLowerCase();

  if (/(workload|job|role|automation).*(shift|change|reduc)/.test(blob) || /workload shift/.test(blob)) {
    return (
      "Cinematic 3D scene, golden-hour light: a chaotic stack of task blocks on the left transforming into a precise illuminated rail on the right, glass and metal materials, shallow depth of field, ultra detailed"
    );
  }
  if (/workflow/.test(blob) && /agent/.test(blob)) {
    return (
      "Cinematic 3D city of machines: a glass rail of connected nodes on the left and a glowing decision hub on the right, sunset light, ultra detailed metal and glass, no screens with writing"
    );
  }
  if (/rag|retrieval|knowledge|document/.test(blob)) {
    return (
      "Cinematic 3D archive: translucent glass panels in a vast library feeding one crystal prism, warm light shafts, ultra detailed, blank faces, no readable writing"
    );
  }
  if (/security|threat|breach|auth/.test(blob)) {
    return (
      "Cinematic 3D fortress of layered glass shields around a luminous core, storm light outside, calm interior, ultra detailed, no hacker clichés"
    );
  }
  if (/cloud|platform|infra|devops/.test(blob)) {
    return (
      "Cinematic 3D cloud of stacked glass platforms and light pipes above a city at dusk, one bright health node, ultra detailed"
    );
  }
  if (/mobile|app/.test(blob)) {
    return (
      "Cinematic 3D product scene: a sleek blank device beside luminous modules assembling in mid air, studio-quality light, ultra detailed, no on-screen text"
    );
  }

  return (
    `Cinematic photorealistic 3D scene for “${title.slice(0, 80)}”: one clear subject in a rich environment, ` +
    "dramatic light, ultra detailed materials, 4k, wide composition, blank surfaces"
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
    "Avoid: flat grey clay models, dull product photos, stock handshakes, cluttered dashboards, illegible UI, random letters, monograms, brands, watermarks",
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
    "generatedImagePrompt must describe a cinematic photorealistic 3D scene with materials, light, and depth.",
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
