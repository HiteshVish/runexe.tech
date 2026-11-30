import "server-only";
import { callGemini, parseJsonFromModel } from "@/lib/blog/ai/gemini";
import { ARTICLE_WRITER_SYSTEM_PROMPT } from "@/lib/blog/ai/prompts";
import { WriterArticleSchema, type ResearchBrief, type WriterArticle } from "@/lib/blog/ai/schemas";
import { AiError } from "@/lib/blog/ai/provider";
import { filterInternalLinks } from "@/lib/blog/runexe-profile";
import { sanitiseCitationUrl } from "@/lib/blog/security/safe-url";
import { slugifyTitle } from "@/lib/blog/validate";
import type { Block, BlogCategory, BlogPost, Reference, Section } from "@/lib/blog/types";
import { BLOG_CATEGORIES } from "@/lib/blog/types";

const WRITER_GEMINI_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    excerpt: { type: "STRING" },
    category: { type: "STRING", enum: [...BLOG_CATEGORIES] },
    intro: { type: "STRING" },
    primaryKeyword: { type: "STRING" },
    secondaryTerms: { type: "ARRAY", items: { type: "STRING" } },
    audience: { type: "STRING" },
    searchIntent: {
      type: "STRING",
      enum: ["informational", "commercial-investigation", "implementation", "comparison"],
    },
    seoTitle: { type: "STRING" },
    metaDescription: { type: "STRING" },
    sections: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          blocks: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                type: { type: "STRING", enum: ["p", "quote", "list", "steps"] },
                text: { type: "STRING" },
                cite: { type: "STRING" },
                items: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      label: { type: "STRING" },
                      title: { type: "STRING" },
                      text: { type: "STRING" },
                      lead: { type: "STRING" },
                    },
                    required: ["text"],
                  },
                },
              },
              required: ["type"],
            },
          },
        },
        required: ["title", "blocks"],
      },
    },
    keyTakeaways: { type: "ARRAY", items: { type: "STRING" } },
    practicalChecklist: { type: "ARRAY", items: { type: "STRING" } },
    coverAlt: { type: "STRING" },
    imagePrompt: { type: "STRING" },
    coverConcept: { type: "STRING" },
    visualType: { type: "STRING", enum: ["editorial-concept", "before-after", "workflow", "metaphor"] },
    cta: {
      type: "OBJECT",
      properties: {
        enabled: { type: "BOOLEAN" },
        text: { type: "STRING" },
        url: { type: "STRING" },
        capability: { type: "STRING" },
      },
      required: ["enabled"],
    },
    diagram: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING" },
        type: { type: "STRING", enum: ["flow", "comparison", "before-after"] },
        nodes: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: { id: { type: "STRING" }, label: { type: "STRING" } },
            required: ["id", "label"],
          },
        },
        edges: { type: "ARRAY", items: { type: "ARRAY", items: { type: "STRING" } } },
        placementAfterSection: { type: "STRING" },
        purpose: { type: "STRING" },
        alt: { type: "STRING" },
      },
      required: ["title", "type", "nodes"],
    },
  },
  required: ["title", "excerpt", "category", "intro", "sections", "coverAlt", "imagePrompt"],
};

function clean(v: unknown): string {
  return typeof v === "string" ? v.replace(/\*\*|__|^#+\s*/g, "").replace(/\s+/g, " ").trim() : "";
}

function toBlock(raw: WriterArticle["sections"][number]["blocks"][number]): Block | null {
  const text = clean(raw.text);
  switch (raw.type) {
    case "p":
      return text ? { type: "p", text } : null;
    case "quote":
      return text ? { type: "quote", text, cite: clean(raw.cite) || "RunExe Technology" } : null;
    case "list": {
      const items = (raw.items ?? [])
        .map((item) => {
          const label = clean(item.label || item.lead);
          const t = clean(item.text);
          if (!label || !t) return null;
          return { lead: /[:.!?]$/.test(label) ? label : `${label}:`, text: t };
        })
        .filter((x): x is { lead: string; text: string } => Boolean(x));
      return items.length ? { type: "list", items } : null;
    }
    case "steps": {
      const items = (raw.items ?? [])
        .map((item) => {
          const title = clean(item.title || item.label).replace(/:$/, "");
          const t = clean(item.text);
          if (!title || !t) return null;
          return { title, text: t };
        })
        .filter((x): x is { title: string; text: string } => Boolean(x));
      return items.length ? { type: "steps", items } : null;
    }
    default:
      return null;
  }
}

function toSections(article: WriterArticle): Section[] {
  const used = new Set<string>();
  const sections: Section[] = [];
  for (const item of article.sections) {
    const title = clean(item.title);
    const blocks = item.blocks.map(toBlock).filter((b): b is Block => b !== null);
    if (!title || !blocks.length) continue;
    const base = slugifyTitle(title) || `section-${sections.length + 1}`;
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    sections.push({ id, title, blocks });
  }
  return sections;
}

function countWords(intro: string, sections: Section[]): number {
  const parts = [intro];
  for (const s of sections) {
    for (const b of s.blocks) {
      if (b.type === "p" || b.type === "quote") parts.push(b.text);
      else if (b.type === "list") parts.push(...b.items.map((i) => `${i.lead} ${i.text}`));
      else parts.push(...b.items.map((i) => `${i.title} ${i.text}`));
    }
  }
  return parts.join(" ").split(/\s+/).filter(Boolean).length;
}

export function referencesFromBrief(brief: ResearchBrief): Reference[] | undefined {
  const refs: Reference[] = [];
  for (const s of brief.sources) {
    const year =
      (s.publishedAt || s.updatedAt || s.retrievedAt || "").slice(0, 4).replace(/\D/g, "") ||
      String(new Date().getFullYear());
    const url = sanitiseCitationUrl(s.url);
    refs.push({
      source: s.publisher || "Source",
      title: s.title,
      year,
      ...(url ? { url } : {}),
    });
  }
  return refs.length ? refs : undefined;
}

export async function writeArticle(
  brief: ResearchBrief,
  opts?: { rewriteNotes?: string[] },
): Promise<{ article: WriterArticle; model: string; usage: unknown }> {
  const user = [
    "Write the article JSON from this ResearchBrief only.",
    "Do not invent facts beyond the brief.",
    opts?.rewriteNotes?.length ? `Required rewrites:\n${opts.rewriteNotes.map((n) => `- ${n}`).join("\n")}` : "",
    JSON.stringify(brief),
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = await callGemini({
    role: "writer",
    system: ARTICLE_WRITER_SYSTEM_PROMPT,
    user,
    temperature: 0.55,
    responseSchema: WRITER_GEMINI_SCHEMA,
  });

  let raw = parseJsonFromModel(result.text);
  let parsed = WriterArticleSchema.safeParse(raw);
  if (!parsed.success) {
    const repair = await callGemini({
      role: "writer",
      system: ARTICLE_WRITER_SYSTEM_PROMPT,
      user: `Fix this JSON so it matches the article schema. Return JSON only.\n\n${result.text}`,
      temperature: 0.2,
      responseSchema: WRITER_GEMINI_SCHEMA,
    });
    raw = parseJsonFromModel(repair.text);
    parsed = WriterArticleSchema.safeParse(raw);
    if (!parsed.success) throw new AiError("Writer returned an article that failed validation.");
  }

  return { article: parsed.data, model: result.model, usage: result.usage };
}

export function writerArticleToDraftFields(
  article: WriterArticle,
  brief: ResearchBrief,
): Pick<
  BlogPost,
  | "title"
  | "excerpt"
  | "category"
  | "intro"
  | "sections"
  | "coverAlt"
  | "references"
  | "seoTitle"
  | "metaDescription"
  | "primaryKeyword"
  | "searchIntent"
  | "canonicalTopic"
  | "readMinutes"
> & {
  imagePrompt: string;
  coverConcept?: string;
  visualType?: BlogPost["visualType"];
  internalLinks?: BlogPost["internalLinks"];
  educationalVisuals?: BlogPost["educationalVisuals"];
} {
  const sections = toSections(article);
  if (!sections.length) throw new AiError("Writer produced no usable sections.");

  // Append takeaways / checklist as native blocks when present.
  if (article.keyTakeaways?.length) {
    sections.push({
      id: "key-takeaways",
      title: "Key takeaways",
      blocks: [
        {
          type: "list",
          items: article.keyTakeaways.map((t, i) => ({
            lead: `${i + 1}.`,
            text: clean(t),
          })),
        },
      ],
    });
  }
  if (article.practicalChecklist?.length) {
    sections.push({
      id: "practical-checklist",
      title: "Practical checklist",
      blocks: [
        {
          type: "steps",
          items: article.practicalChecklist.map((t, i) => ({
            title: `Step ${i + 1}`,
            text: clean(t),
          })),
        },
      ],
    });
  }

  if (article.cta?.enabled && article.cta.text) {
    sections.push({
      id: "next-step",
      title: "What to do next",
      blocks: [
        {
          type: "p",
          text: clean(article.cta.text),
        },
      ],
    });
  }

  const category = (BLOG_CATEGORIES.find((c) => c === article.category) ?? "Technology News") as BlogCategory;
  const intro = clean(article.intro);
  const ctaLinks =
    article.cta?.enabled || brief.runexeRelevance.relevant
      ? filterInternalLinks([
          {
            url: article.cta?.url || "/#contact",
            reason:
              clean(article.cta?.text) ||
              brief.runexeRelevance.reason ||
              article.cta?.capability ||
              "Start a project",
          },
        ])
      : [];
  const internalLinks = [...ctaLinks, ...filterInternalLinks(brief.suggestedInternalLinks)]
    .filter((l, i, arr) => arr.findIndex((x) => x.url === l.url) === i)
    .map((l) => ({
      url: l.url,
      reason: l.reason,
      anchor: l.anchor,
    }));

  const educationalVisuals = article.diagram
    ? [
        {
          type: "svg-diagram" as const,
          placementAfterSection: article.diagram.placementAfterSection,
          purpose: article.diagram.purpose || article.diagram.title,
          alt: article.diagram.alt || article.diagram.title,
          diagramSpec: {
            title: article.diagram.title,
            type: article.diagram.type,
            nodes: article.diagram.nodes,
            edges: (article.diagram.edges ?? []).map((e) => [String(e[0]), String(e[1])] as [string, string]),
          },
        },
      ]
    : undefined;

  return {
    title: clean(article.title),
    excerpt: clean(article.excerpt) || intro.slice(0, 200),
    category,
    intro,
    sections,
    coverAlt: clean(article.coverAlt),
    references: referencesFromBrief(brief),
    seoTitle: clean(article.seoTitle) || undefined,
    metaDescription: clean(article.metaDescription) || undefined,
    primaryKeyword: clean(article.primaryKeyword) || undefined,
    searchIntent: article.searchIntent || brief.searchIntent,
    canonicalTopic: brief.canonicalTopic,
    readMinutes: Math.max(1, Math.ceil(countWords(intro, sections) / 200)),
    imagePrompt: clean(article.imagePrompt),
    coverConcept: clean(article.coverConcept) || undefined,
    visualType: article.visualType,
    internalLinks: internalLinks.length ? internalLinks : undefined,
    educationalVisuals,
  };
}
