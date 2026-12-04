import "server-only";
import fs from "fs";
import path from "path";
import { blogDataDir } from "@/lib/blog/db";
import { imageKind } from "@/lib/blog/image-file";
import { deleteCoverObject, putCoverObject, r2Configured } from "@/lib/blog/r2-media";
import { StorageError } from "@/lib/blog/storage-error";

/**
 * Generated cover images live next to blog.db rather than in public/, because
 * Next.js only serves public/ files that existed when the server started.
 * They are served by app/media/blog/[file]/route.ts.
 */
export function blogMediaDir(): string {
  return path.join(blogDataDir(), "blog-media");
}
/** Covers shipped in the deployment bundle (read-only on Vercel). */
export const BUNDLED_BLOG_MEDIA_DIR = path.join(process.cwd(), "data", "blog-media");
export const MEDIA_URL_PREFIX = "/media/blog/";

const FILE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(jpg|png|webp)$/;

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function insideDir(root: string, filePath: string): boolean {
  const resolved = path.resolve(filePath);
  const base = path.resolve(root);
  return resolved.startsWith(`${base}${path.sep}`);
}

/** Absolute path and content type for a media file name, or null when the name is not one we could have written. */
export function resolveMediaFile(name: string): { filePath: string; contentType: string; bundled: boolean } | null {
  if (!FILE_RE.test(name) || name.includes("/") || name.includes("\\") || name.includes("..")) return null;
  const ext = name.slice(name.lastIndexOf(".") + 1);
  const contentType = CONTENT_TYPES[ext];
  const runtimePath = path.join(blogMediaDir(), name);
  if (insideDir(blogMediaDir(), runtimePath) && fs.existsSync(runtimePath)) {
    return { filePath: runtimePath, contentType, bundled: false };
  }
  const bundledPath = path.join(BUNDLED_BLOG_MEDIA_DIR, name);
  if (insideDir(BUNDLED_BLOG_MEDIA_DIR, bundledPath) && fs.existsSync(bundledPath)) {
    return { filePath: bundledPath, contentType, bundled: true };
  }
  if (!insideDir(blogMediaDir(), runtimePath)) return null;
  return { filePath: runtimePath, contentType, bundled: false };
}

export type MediaAccess = "public" | "private" | "hidden";

/** Published and bundled covers stay public. Draft files need an admin session. */
export function mediaAccess(input: { bundled: boolean; referencedByPublished: boolean; admin: boolean }): MediaAccess {
  if (input.bundled || input.referencedByPublished) return "public";
  if (input.admin) return "private";
  return "hidden";
}

function coverName(slug: string, ext: "jpg" | "png" | "webp"): string {
  const cleaned = slug.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return `${cleaned || "cover"}-${Date.now().toString(36)}.${ext}`;
}

/** Saves a cover and returns its public URL. Each save gets a new name, so the URL can be cached forever. */
export async function saveCover(slug: string, bytes: Buffer, ext: "jpg" | "png" | "webp"): Promise<string> {
  const kind = imageKind(bytes);
  if (kind !== ext) throw new StorageError("The image could not be saved.");
  const name = coverName(slug, ext);
  if (!FILE_RE.test(name)) throw new StorageError("The image could not be saved.");
  const mime = CONTENT_TYPES[ext];
  if (r2Configured()) {
    const stored = await putCoverObject(name, bytes, mime);
    if (!stored) throw new StorageError("The image could not be saved.");
    try {
      fs.mkdirSync(blogMediaDir(), { recursive: true });
      fs.writeFileSync(path.join(blogMediaDir(), name), bytes);
    } catch {
      // The object store copy is the durable one.
    }
    return `${MEDIA_URL_PREFIX}${name}`;
  }
  // On Vercel, /tmp files are not shared. A data URL travels inside the database until R2 is configured.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    if (bytes.length > 500_000) throw new StorageError("The image could not be saved.");
    return `data:${mime};base64,${bytes.toString("base64")}`;
  }
  fs.mkdirSync(blogMediaDir(), { recursive: true });
  fs.writeFileSync(path.join(blogMediaDir(), name), bytes);
  return `${MEDIA_URL_PREFIX}${name}`;
}

/** Removes a generated cover. Covers under /assets/, bundled files, and unknown URLs are left alone. */
export async function deleteCoverFile(coverUrl: string | undefined): Promise<void> {
  if (!coverUrl?.startsWith(MEDIA_URL_PREFIX)) return;
  const name = coverUrl.slice(MEDIA_URL_PREFIX.length);
  if (!FILE_RE.test(name)) return;
  await deleteCoverObject(name);
  const file = resolveMediaFile(name);
  if (!file || file.bundled || !insideDir(blogMediaDir(), file.filePath)) return;
  try {
    fs.unlinkSync(file.filePath);
  } catch {
    // Already gone.
  }
}
