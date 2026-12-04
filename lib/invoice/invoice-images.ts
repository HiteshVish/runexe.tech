import sharp from "sharp";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_EDGE = 1600;

/**
 * Decodes a PNG or JPEG data URL and emits a new data URL from the re-encoded bytes.
 * Returns null for remote URLs, SVG, HTML, or anything sharp cannot read as a bitmap.
 */
export async function sealInvoiceImage(src: string | null): Promise<string | null> {
  if (!src) return null;
  const match = /^data:image\/(png|jpeg);base64,([a-z0-9+/=\s]+)$/i.exec(src);
  if (!match) return null;
  const jpeg = match[1].toLowerCase() === "jpeg";
  try {
    const input = Buffer.from(match[2], "base64");
    if (input.length === 0 || input.length > MAX_IMAGE_BYTES) return null;
    const pipeline = sharp(input, { limitInputPixels: 16_000_000, animated: false, failOn: "error" })
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true });
    const out = jpeg ? await pipeline.jpeg({ quality: 85 }).toBuffer() : await pipeline.png().toBuffer();
    if (out.length === 0 || out.length > MAX_IMAGE_BYTES) return null;
    return `data:image/${jpeg ? "jpeg" : "png"};base64,${out.toString("base64")}`;
  } catch {
    return null;
  }
}
