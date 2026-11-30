import fs from "fs";
import { resolveMediaFile } from "@/lib/blog/media";

type Ctx = { params: Promise<{ file: string }> };

/** Serves AI-generated blog covers stored in the blog data folder. */
export async function GET(_request: Request, context: Ctx) {
  const { file } = await context.params;
  const media = resolveMediaFile(file);
  if (!media) return new Response("Not found", { status: 404 });

  let bytes: Buffer;
  try {
    bytes = await fs.promises.readFile(media.filePath);
  } catch {
    return new Response("Not found", { status: 404 });
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": media.contentType,
      "Content-Length": String(bytes.length),
      // File names change whenever a cover is regenerated, so a URL never changes its content.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
