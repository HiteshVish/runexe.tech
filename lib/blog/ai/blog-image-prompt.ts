const MAX_PROMPT = 2000;

export type BlogImagePromptInput = {
  title: string;
  category?: string;
  excerpt?: string;
  headings?: string[];
  keywords?: string[];
  customPrompt?: string;
};

function clean(value: string | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** Hero brief sent to Flux. The article fills the topic, summary, and concepts. */
export function buildBlogImagePrompt(input: BlogImagePromptInput): string {
  const title = clean(input.title).slice(0, 180) || "Untitled article";
  const excerpt = clean(input.excerpt).slice(0, 320) || title;
  const concepts = [input.category, ...(input.headings ?? []), ...(input.keywords ?? [])]
    .map(clean)
    .filter(Boolean)
    .slice(0, 8);
  const custom = clean(input.customPrompt).slice(0, 400);

  const prompt = [
    "Generate a visually stunning 3D hero illustration for a technology blog article. The image must instantly help the reader understand the article topic.",
    `Topic: ${title}.`,
    `Summary: ${excerpt}.`,
    concepts.length ? `Important concepts: ${concepts.join("; ")}.` : "",
    custom ? `Primary visual direction: ${custom}.` : "",
    "Visual direction: premium 3D/isometric illustration, futuristic but clean, highly polished and professional, elegant, minimal, and informative, white or light neutral background, red, dark grey, charcoal, and soft metallic accents, cinematic lighting, soft glow, layered depth, subtle reflections, high-end editorial tech visual style, easy-to-understand concept, balanced composition with one clear focal area, no random labels, no watermark, no text, no letters, no numbers, no noisy background.",
    "Subject guidance: show the concept as a visual system or process. Use connected nodes, smart workflows, automation paths, structured networks, data flow, cloud links, or intelligent infrastructure where appropriate. Make the image feel modern, intelligent, and useful. Make it eye-catching enough for a blog cover.",
    "Quality: 4K look, crisp details, clean edges, strong depth, beautiful lighting, wow effect.",
  ]
    .filter(Boolean)
    .join(" ");

  return prompt.slice(0, MAX_PROMPT);
}
