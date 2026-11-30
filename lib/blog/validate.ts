import { BLOG_CATEGORIES, type Block, type BlogCategory, type BlogPost, type Reference, type Section } from "@/lib/blog/types";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type ValidationResult = { ok: true; post: BlogPost } | { ok: false; errors: string[] };

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseBlock(raw: unknown, path: string, errors: string[]): Block | null {
  if (!isObject(raw) || typeof raw.type !== "string") {
    errors.push(`${path}: invalid block`);
    return null;
  }
  switch (raw.type) {
    case "p": {
      if (typeof raw.text !== "string" || !raw.text.trim()) {
        errors.push(`${path}: paragraph text required`);
        return null;
      }
      return { type: "p", text: raw.text.trim() };
    }
    case "quote": {
      if (typeof raw.text !== "string" || !raw.text.trim()) {
        errors.push(`${path}: quote text required`);
        return null;
      }
      if (typeof raw.cite !== "string" || !raw.cite.trim()) {
        errors.push(`${path}: quote cite required`);
        return null;
      }
      return { type: "quote", text: raw.text.trim(), cite: raw.cite.trim() };
    }
    case "list": {
      if (!Array.isArray(raw.items) || raw.items.length === 0) {
        errors.push(`${path}: list needs at least one item`);
        return null;
      }
      const items: { lead: string; text: string }[] = [];
      raw.items.forEach((item, i) => {
        if (!isObject(item)) {
          errors.push(`${path}.items[${i}]: invalid item`);
          return;
        }
        if (typeof item.lead !== "string" || !item.lead.trim()) {
          errors.push(`${path}.items[${i}]: lead required`);
          return;
        }
        if (typeof item.text !== "string" || !item.text.trim()) {
          errors.push(`${path}.items[${i}]: text required`);
          return;
        }
        items.push({ lead: item.lead.trim(), text: item.text.trim() });
      });
      if (items.length === 0) return null;
      return { type: "list", items };
    }
    case "steps": {
      if (!Array.isArray(raw.items) || raw.items.length === 0) {
        errors.push(`${path}: steps need at least one item`);
        return null;
      }
      const items: { title: string; text: string }[] = [];
      raw.items.forEach((item, i) => {
        if (!isObject(item)) {
          errors.push(`${path}.items[${i}]: invalid step`);
          return;
        }
        if (typeof item.title !== "string" || !item.title.trim()) {
          errors.push(`${path}.items[${i}]: title required`);
          return;
        }
        if (typeof item.text !== "string" || !item.text.trim()) {
          errors.push(`${path}.items[${i}]: text required`);
          return;
        }
        items.push({ title: item.title.trim(), text: item.text.trim() });
      });
      if (items.length === 0) return null;
      return { type: "steps", items };
    }
    default:
      errors.push(`${path}: unknown block type`);
      return null;
  }
}

function parseSection(raw: unknown, index: number, errors: string[]): Section | null {
  const path = `sections[${index}]`;
  if (!isObject(raw)) {
    errors.push(`${path}: invalid section`);
    return null;
  }
  if (typeof raw.id !== "string" || !SLUG_RE.test(raw.id)) {
    errors.push(`${path}: id must be a lowercase slug`);
    return null;
  }
  if (typeof raw.title !== "string" || !raw.title.trim()) {
    errors.push(`${path}: title required`);
    return null;
  }
  if (!Array.isArray(raw.blocks) || raw.blocks.length === 0) {
    errors.push(`${path}: at least one block required`);
    return null;
  }
  const blocks: Block[] = [];
  raw.blocks.forEach((b, i) => {
    const block = parseBlock(b, `${path}.blocks[${i}]`, errors);
    if (block) blocks.push(block);
  });
  if (blocks.length === 0) return null;
  return { id: raw.id, title: raw.title.trim(), blocks };
}

function parseReferences(raw: unknown, errors: string[]): Reference[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) {
    errors.push("references: must be an array");
    return undefined;
  }
  const refs: Reference[] = [];
  raw.forEach((r, i) => {
    if (!isObject(r)) {
      errors.push(`references[${i}]: invalid`);
      return;
    }
    if (typeof r.source !== "string" || !r.source.trim()) {
      errors.push(`references[${i}]: source required`);
      return;
    }
    if (typeof r.title !== "string" || !r.title.trim()) {
      errors.push(`references[${i}]: title required`);
      return;
    }
    if (typeof r.year !== "string" || !r.year.trim()) {
      errors.push(`references[${i}]: year required`);
      return;
    }
    const ref: Reference = { source: r.source.trim(), title: r.title.trim(), year: r.year.trim() };
    if (typeof r.url === "string" && r.url.trim()) {
      ref.url = r.url.trim();
    }
    refs.push(ref);
  });
  return refs.length ? refs : undefined;
}

export function parseBlogPost(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObject(raw)) {
    return { ok: false, errors: ["Invalid post body"] };
  }

  if (typeof raw.slug !== "string" || !SLUG_RE.test(raw.slug)) {
    errors.push("slug must be lowercase letters, numbers, and hyphens");
  }
  if (typeof raw.title !== "string" || !raw.title.trim()) {
    errors.push("title required");
  }
  if (typeof raw.excerpt !== "string" || !raw.excerpt.trim()) {
    errors.push("excerpt required");
  }
  if (typeof raw.category !== "string" || !BLOG_CATEGORIES.includes(raw.category as BlogCategory)) {
    errors.push("category invalid");
  }
  if (typeof raw.date !== "string" || !DATE_RE.test(raw.date)) {
    errors.push("date must be YYYY-MM-DD");
  }
  const readMinutes = Number(raw.readMinutes);
  if (!Number.isFinite(readMinutes) || readMinutes < 1) {
    errors.push("readMinutes must be at least 1");
  }
  const popularity = Number(raw.popularity);
  if (!Number.isFinite(popularity)) {
    errors.push("popularity must be a number");
  }
  if (typeof raw.cover !== "string" || !raw.cover.trim()) {
    errors.push("cover URL required");
  }
  if (typeof raw.coverAlt !== "string" || !raw.coverAlt.trim()) {
    errors.push("cover alt text required");
  }
  if (typeof raw.author !== "string" || !raw.author.trim()) {
    errors.push("author required");
  }
  if (typeof raw.intro !== "string" || !raw.intro.trim()) {
    errors.push("intro required");
  }
  if (!Array.isArray(raw.sections) || raw.sections.length === 0) {
    errors.push("at least one section required");
  }

  const sections: Section[] = [];
  if (Array.isArray(raw.sections)) {
    raw.sections.forEach((s, i) => {
      const section = parseSection(s, i, errors);
      if (section) sections.push(section);
    });
  }

  const references = parseReferences(raw.references, errors);
  const featured = raw.featured === true || raw.featured === 1 || raw.featured === "1";
  if (raw.status !== undefined && raw.status !== "draft" && raw.status !== "published") {
    errors.push("status must be draft or published");
  }

  if (errors.length > 0 || sections.length === 0) {
    return { ok: false, errors: errors.length ? errors : ["sections invalid"] };
  }

  const post: BlogPost = {
    status: raw.status === "draft" ? "draft" : "published",
    slug: (raw.slug as string).trim(),
    title: (raw.title as string).trim(),
    excerpt: (raw.excerpt as string).trim(),
    category: raw.category as BlogCategory,
    date: raw.date as string,
    readMinutes: Math.round(readMinutes),
    popularity: Math.round(popularity),
    cover: (raw.cover as string).trim(),
    coverAlt: (raw.coverAlt as string).trim(),
    author: (raw.author as string).trim(),
    intro: (raw.intro as string).trim(),
    sections,
    references,
  };
  if (featured) post.featured = true;

  // Optional additive fields — ignore invalid shapes rather than failing legacy edits.
  if (typeof raw.seoTitle === "string" && raw.seoTitle.trim()) post.seoTitle = raw.seoTitle.trim();
  if (typeof raw.metaDescription === "string" && raw.metaDescription.trim()) {
    post.metaDescription = raw.metaDescription.trim();
  }
  if (typeof raw.primaryKeyword === "string" && raw.primaryKeyword.trim()) {
    post.primaryKeyword = raw.primaryKeyword.trim();
  }
  if (typeof raw.searchIntent === "string") post.searchIntent = raw.searchIntent;
  if (typeof raw.canonicalTopic === "string") post.canonicalTopic = raw.canonicalTopic;
  if (typeof raw.topicFingerprint === "string") post.topicFingerprint = raw.topicFingerprint;
  if (raw.researchStatus === "verified" || raw.researchStatus === "partial" || raw.researchStatus === "unavailable") {
    post.researchStatus = raw.researchStatus;
  }
  if (typeof raw.researchedAt === "string") post.researchedAt = raw.researchedAt;
  if (raw.researchJson !== undefined) post.researchJson = raw.researchJson;
  if (raw.sourcesJson !== undefined) post.sourcesJson = raw.sourcesJson;
  if (Array.isArray(raw.internalLinks)) post.internalLinks = raw.internalLinks as BlogPost["internalLinks"];
  if (typeof raw.imagePrompt === "string") post.imagePrompt = raw.imagePrompt;
  if (typeof raw.coverConcept === "string") post.coverConcept = raw.coverConcept;
  if (typeof raw.visualType === "string") post.visualType = raw.visualType as BlogPost["visualType"];
  if (raw.qualityStatus === "passed" || raw.qualityStatus === "warning" || raw.qualityStatus === "failed") {
    post.qualityStatus = raw.qualityStatus;
  }
  if (typeof raw.qualityScore === "number") post.qualityScore = raw.qualityScore;
  if (Array.isArray(raw.generationWarnings)) post.generationWarnings = raw.generationWarnings.map(String);
  if (typeof raw.aiGenerationVersion === "string") post.aiGenerationVersion = raw.aiGenerationVersion;
  if (raw.aiGenerated === true) post.aiGenerated = true;
  if (typeof raw.lastFactCheckedAt === "string") post.lastFactCheckedAt = raw.lastFactCheckedAt;
  if (Array.isArray(raw.educationalVisuals)) {
    post.educationalVisuals = raw.educationalVisuals as BlogPost["educationalVisuals"];
  }
  if (raw.coverMeta && typeof raw.coverMeta === "object") post.coverMeta = raw.coverMeta as BlogPost["coverMeta"];

  return { ok: true, post };
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    // Cutting at 80 characters can leave a trailing hyphen, which is not a valid slug.
    .replace(/-+$/, "");
}