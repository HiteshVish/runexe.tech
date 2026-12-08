import type { BlogPost } from "@/lib/blog/types";

/** Browser-only handoff so a freshly generated draft opens even before remote DB sync is visible. */
export const DRAFT_HANDOFF_PREFIX = "runexe:blog-draft:";
/** Separate from the draft prefix so cover data is not parsed as a post. */
export const DRAFT_COVER_PREFIX = "runexe:blog-cover:";

export function draftHandoffKey(slug: string): string {
  return `${DRAFT_HANDOFF_PREFIX}${slug}`;
}

export function draftCoverHandoffKey(slug: string): string {
  return `${DRAFT_COVER_PREFIX}${slug}`;
}

/** localStorage is shared by every tab. sessionStorage keeps drafts from the previous version. */
function browserStores(): Storage[] {
  const found: Storage[] = [];
  if (typeof localStorage !== "undefined") found.push(localStorage);
  if (typeof sessionStorage !== "undefined") found.push(sessionStorage);
  return found;
}

function readRaw(key: string): string | null {
  const [local, session] = browserStores();
  const fromLocal = local?.getItem(key) ?? null;
  if (fromLocal) return fromLocal;
  const fromSession = session && session !== local ? session.getItem(key) : null;
  if (fromSession && local) {
    try {
      local.setItem(key, fromSession);
    } catch {
      // A full local store still leaves the session copy readable in this tab.
    }
  }
  return fromSession;
}

function writeRaw(key: string, value: string): void {
  for (const store of browserStores()) {
    try {
      store.setItem(key, value);
    } catch {
      // Quota or private mode. The other store may still accept it.
    }
  }
}

export function saveDraftHandoff(post: BlogPost): void {
  writeRaw(draftHandoffKey(post.slug), JSON.stringify(post));
}

export function saveDraftCoverHandoff(slug: string, dataUrl: string): void {
  if (!dataUrl.startsWith("data:image/")) return;
  writeRaw(draftCoverHandoffKey(slug), dataUrl);
}

export function forgetDraftHandoff(slug: string): void {
  for (const store of browserStores()) {
    store.removeItem(draftHandoffKey(slug));
    store.removeItem(draftCoverHandoffKey(slug));
  }
}

export function readDraftHandoff(slug: string): BlogPost | null {
  try {
    const raw = readRaw(draftHandoffKey(slug));
    if (!raw) return null;
    const post = JSON.parse(raw) as BlogPost;
    return post?.slug === slug && post.title ? post : null;
  } catch {
    return null;
  }
}

export function readDraftCoverHandoff(slug: string): string | null {
  const raw = readRaw(draftCoverHandoffKey(slug)) ?? "";
  return raw.startsWith("data:image/") ? raw : null;
}

/** Uses the cover saved in this browser when the post still points at a file on one server. */
export function draftWithLocalCover(post: BlogPost): BlogPost {
  const cover = readDraftCoverHandoff(post.slug);
  return cover ? { ...post, cover } : post;
}

/** Drafts saved in this browser that the current server instance may not have. */
export function listDraftHandoffs(): BlogPost[] {
  const slugs = new Set<string>();
  for (const store of browserStores()) {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith(DRAFT_HANDOFF_PREFIX)) slugs.add(key.slice(DRAFT_HANDOFF_PREFIX.length));
    }
  }
  return [...slugs].map((slug) => readDraftHandoff(slug)).filter((post): post is BlogPost => Boolean(post));
}
