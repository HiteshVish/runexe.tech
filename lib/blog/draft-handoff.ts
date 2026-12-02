/** Browser-only handoff so a freshly generated draft opens even before remote DB sync is visible. */
export const DRAFT_HANDOFF_PREFIX = "runexe:blog-draft:";

export function draftHandoffKey(slug: string): string {
  return `${DRAFT_HANDOFF_PREFIX}${slug}`;
}
