export const BLOG_CATEGORIES = [
  "Artificial Intelligence",
  "Business Automation",
  "Company Strategies",
  "Digital Transformation",
  "Business Growth",
  "Emerging Technology",
  "Technology News",
  "Case Studies",
] as const;

export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

export type Block =
  | { type: "p"; text: string }
  | { type: "quote"; text: string; cite: string }
  | { type: "list"; items: { lead: string; text: string }[] }
  | { type: "steps"; items: { title: string; text: string }[] };

export type Section = { id: string; title: string; blocks: Block[] };

export type Reference = { source: string; title: string; year: string; url?: string };

export type PostStatus = "draft" | "published";

export type ResearchStatus = "verified" | "partial" | "unavailable";

export type QualityStatus = "passed" | "warning" | "failed";

export type VisualType = "editorial-concept" | "before-after" | "workflow" | "metaphor";

export type EducationalVisual = {
  type: "svg-diagram" | "html-diagram" | "generated-image";
  placementAfterSection?: string;
  purpose: string;
  alt: string;
  diagramSpec?: {
    title: string;
    type: "flow" | "comparison" | "before-after";
    nodes: Array<{ id: string; label: string }>;
    edges: Array<[string, string]>;
  };
};

export type CoverMeta = {
  width?: number;
  height?: number;
  sourceWidth?: number;
  sourceHeight?: number;
  model?: string;
  steps?: number;
  prompt?: string;
  generatedAt?: string;
};

export type InternalLink = { url: string; reason: string; anchor?: string };

export type BlogPost = {
  /** Drafts are visible in the admin only. Missing means published. */
  status?: PostStatus;
  slug: string;
  title: string;
  excerpt: string;
  category: BlogCategory;
  /** ISO date, YYYY-MM-DD */
  date: string;
  readMinutes: number;
  /** Relative score used for the "Most Popular" sort. */
  popularity: number;
  cover: string;
  coverAlt: string;
  featured?: boolean;
  author: string;
  intro: string;
  sections: Section[];
  references?: Reference[];

  // Additive AI / SEO fields (optional for legacy posts)
  seoTitle?: string;
  metaDescription?: string;
  primaryKeyword?: string;
  searchIntent?: string;
  canonicalTopic?: string;
  topicFingerprint?: string;
  researchStatus?: ResearchStatus;
  researchedAt?: string;
  researchJson?: unknown;
  sourcesJson?: unknown;
  internalLinks?: InternalLink[];
  imagePrompt?: string;
  coverConcept?: string;
  visualType?: VisualType;
  qualityStatus?: QualityStatus;
  qualityScore?: number;
  generationWarnings?: string[];
  aiGenerationVersion?: string;
  aiGenerated?: boolean;
  lastFactCheckedAt?: string;
  educationalVisuals?: EducationalVisual[];
  coverMeta?: CoverMeta;
};

export function formatPostDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
}
