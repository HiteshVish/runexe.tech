/**
 * Verified public RunExe positioning and internal link allowlist.
 * Prefer this over inventing capabilities or URLs in AI prompts.
 */

export const RUNEXE_CAPABILITIES = [
  "Custom Software",
  "AI Automation",
  "Mobile Apps",
  "Cloud Platforms",
  "Digital Products",
] as const;

export type RunexeCapability = (typeof RUNEXE_CAPABILITIES)[number];

export const RUNEXE_POSITIONING = {
  name: "RunExe Technology",
  site: "https://runexe.tech",
  summary:
    "RunExe Technology is a software engineering studio that builds custom software platforms, AI automation, mobile apps, cloud products and digital products.",
  capabilities: [...RUNEXE_CAPABILITIES],
  deliveryNotes: [
    "Discovery before implementation",
    "Design and architecture",
    "Weekly sprint delivery",
    "Testing, security and launch",
    "Ongoing iteration",
  ],
  tone: "Technically confident, concise, pragmatic, execution-focused. Point of view, not a sales script.",
  neverInvent: [
    "client results",
    "ROI or percentage savings",
    "project architecture for named clients",
    "testimonials",
    "traffic or revenue figures",
    "employee counts",
  ],
} as const;

/** Paths and hashes that may appear as internal links in AI drafts. */
export const INTERNAL_LINK_ALLOWLIST = [
  { url: "/", reason: "Home" },
  { url: "/#about", reason: "About" },
  { url: "/#services", reason: "Services" },
  { url: "/#process", reason: "Process" },
  { url: "/#contact", reason: "Start a project / contact" },
  { url: "/projects", reason: "Projects" },
  { url: "/tools", reason: "Free tools" },
  { url: "/blog", reason: "Blog index" },
  { url: "/tools/invoice", reason: "Invoice generator" },
  { url: "/tools/speed-test", reason: "Speed test" },
  { url: "/tools/tempmail", reason: "Temporary email" },
  { url: "/tools/json-formatter", reason: "JSON formatter" },
  { url: "/tools/password-generator", reason: "Password generator" },
] as const;

const ALLOWED = new Set<string>(INTERNAL_LINK_ALLOWLIST.map((l) => l.url));

export function isAllowedInternalUrl(url: string): boolean {
  if (ALLOWED.has(url)) return true;
  // Related blog posts: /blog/<slug>
  if (/^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url)) return true;
  return false;
}

export function filterInternalLinks(
  links: Array<{ url: string; reason?: string; anchor?: string }>,
): Array<{ url: string; reason: string; anchor?: string; verified: true }> {
  return links
    .filter((l) => isAllowedInternalUrl(l.url))
    .map((l) => ({
      url: l.url,
      reason: l.reason ?? "Related",
      anchor: l.anchor,
      verified: true as const,
    }));
}

export function capabilityPromptBlock(): string {
  return [
    `Verified capabilities: ${RUNEXE_CAPABILITIES.join(", ")}.`,
    `Verified internal URLs only: ${INTERNAL_LINK_ALLOWLIST.map((l) => l.url).join(", ")}, plus /blog/<slug>.`,
    "Never invent client results, ROI, testimonials or named case-study outcomes.",
    "Mention RunExe only when the topic maps to a verified capability; keep CTAs low-pressure.",
  ].join("\n");
}
