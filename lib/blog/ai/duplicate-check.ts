import type { BlogPost } from "@/lib/blog/types";

const STOP = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "for",
  "to",
  "of",
  "in",
  "on",
  "with",
  "your",
  "you",
  "is",
  "are",
  "how",
  "what",
  "why",
  "when",
  "vs",
  "versus",
]);

export function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/[\s-]+/)
      .filter((t) => t.length > 1 && !STOP.has(t)),
  );
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function topicFingerprint(topic: string, excerpt = ""): string {
  return [...tokenize(`${topic} ${excerpt}`)].sort().join(" ");
}

export type DuplicateMatch = {
  slug: string;
  title: string;
  similarity: number;
};

export type DuplicateCheckResult = {
  fingerprint: string;
  closest: DuplicateMatch | null;
  isDuplicate: boolean;
  threshold: number;
};

function defaultThreshold(): number {
  const raw = Number(process.env.AI_DUPLICATE_THRESHOLD ?? "0.55");
  return Number.isFinite(raw) ? Math.min(0.95, Math.max(0.2, raw)) : 0.55;
}

/** Lexical near-duplicate detection against existing post titles and excerpts. */
export function checkSemanticDuplicate(
  topic: string,
  posts: Array<Pick<BlogPost, "slug" | "title" | "excerpt">>,
  threshold = defaultThreshold(),
): DuplicateCheckResult {
  const fingerprint = topicFingerprint(topic);
  const topicTokens = tokenize(topic);
  let closest: DuplicateMatch | null = null;

  for (const post of posts) {
    const sim = Math.max(
      jaccard(topicTokens, tokenize(post.title)),
      jaccard(topicTokens, tokenize(`${post.title} ${post.excerpt}`)),
    );
    if (!closest || sim > closest.similarity) {
      closest = { slug: post.slug, title: post.title, similarity: sim };
    }
  }

  return {
    fingerprint,
    closest,
    isDuplicate: Boolean(closest && closest.similarity >= threshold),
    threshold,
  };
}
