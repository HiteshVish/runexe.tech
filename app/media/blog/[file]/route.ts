import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { verifySessionTokenEdge, SESSION_COOKIE } from "@/lib/blog/admin-session";
import { publishedPostReferencesMedia } from "@/lib/blog/db";
import { BUNDLED_BLOG_MEDIA_DIR, mediaAccess, resolveMediaFile } from "@/lib/blog/media";
import { getCoverObject } from "@/lib/blog/r2-media";

type Ctx = { params: Promise<{ file: string }> };

/** Serves blog covers. Bundled and published files are public. Draft files require an admin session. */
export async function GET(request: NextRequest, context: Ctx) {
  const { file } = await context.params;
  const media = resolveMediaFile(file);
  if (!media) return new Response("Not found", { status: 404 });

  const bundled =
    media.bundled && path.resolve(media.filePath).startsWith(`${path.resolve(BUNDLED_BLOG_MEDIA_DIR)}${path.sep}`);
  let referencedByPublished = false;
  if (!bundled) {
    try {
      referencedByPublished = await publishedPostReferencesMedia(file);
    } catch {
      referencedByPublished = false;
    }
  }
  const admin = await verifySessionTokenEdge(
    request.cookies.get(SESSION_COOKIE)?.value,
    process.env.BLOG_ADMIN_SECRET,
  );
  const access = mediaAccess({ bundled, referencedByPublished, admin });
  if (access === "hidden") return new Response("Not found", { status: 404 });

  let bytes: Buffer | null = null;
  try {
    if (fs.existsSync(media.filePath)) bytes = await fs.promises.readFile(media.filePath);
  } catch {
    bytes = null;
  }
  if (!bytes && !bundled) bytes = await getCoverObject(file);
  if (!bytes) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": media.contentType,
      "Content-Length": String(bytes.length),
      "Cache-Control": access === "public" ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
