import "server-only";
import fs from "fs";
import path from "path";
import { BLOG_DATA_DIR } from "@/lib/blog/db";

/**
 * Generated cover images live next to blog.db rather than in public/, because
 * Next.js only serves public/ files that existed when the server started.
 * They are served by app/media/blog/[file]/route.ts.
 */
export const BLOG_MEDIA_DIR = path.join(BLOG_DATA_DIR, "blog-media");
/** Covers shipped in the deployment bundle (read-only on Vercel). */
export const BUNDLED_BLOG_MEDIA_DIR = path.join(process.cwd(), "data", "blog-media");
export const MEDIA_URL_PREFIX = "/media/blog/";

const FILE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(jpg|png|webp)$/;

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Absolute path and content type for a media file name, or null when the name is not one we could have written. */
export function resolveMediaFile(name: string): { filePath: string; contentType: string } | null {
  if (!FILE_RE.test(name)) return null;
  const ext = name.slice(name.lastIndexOf(".") + 1);
  const contentType = CONTENT_TYPES[ext];
  const runtimePath = path.join(BLOG_MEDIA_DIR, name);
  if (fs.existsSync(runtimePath)) return { filePath: runtimePath, contentType };
  const bundledPath = path.join(BUNDLED_BLOG_MEDIA_DIR, name);
  if (fs.existsSync(bundledPath)) return { filePath: bundledPath, contentType };
  return { filePath: runtimePath, contentType };
}

/** Saves a cover and returns its public URL. Each save gets a new name, so the URL can be cached forever. */
export function saveCover(slug: string, bytes: Buffer, ext: "jpg" | "png" | "webp"): string {
  // On Vercel /tmp files are not shared across instances — embed the image so it survives with the DB.
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const mime = ext === "jpg" ? "image/jpeg" : ext === "png" ? "image/png" : "image/webp";
    return `data:${mime};base64,${bytes.toString("base64")}`;
  }
  fs.mkdirSync(BLOG_MEDIA_DIR, { recursive: true });
  const name = `${slug}-${Date.now().toString(36)}.${ext}`;
  fs.writeFileSync(path.join(BLOG_MEDIA_DIR, name), bytes);
  return `${MEDIA_URL_PREFIX}${name}`;
}

/** Removes a generated cover. Covers under /assets/ and unknown URLs are left alone. */
export function deleteCoverFile(coverUrl: string | undefined): void {
  if (!coverUrl?.startsWith(MEDIA_URL_PREFIX)) return;
  const file = resolveMediaFile(coverUrl.slice(MEDIA_URL_PREFIX.length));
  if (!file) return;
  try {
    fs.unlinkSync(file.filePath);
  } catch {
    // Already gone.
  }
}
