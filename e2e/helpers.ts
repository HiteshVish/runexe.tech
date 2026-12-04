import { PDFDocument, StandardFonts } from "pdf-lib";
import type { Page } from "@playwright/test";

export async function quietMotion(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
}

export async function twoPagePdf(first: string, second: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const a = doc.addPage();
  a.drawText(first, { x: 48, y: 720, size: 18, font });
  const b = doc.addPage();
  b.drawText(second, { x: 48, y: 720, size: 18, font });
  return Buffer.from(await doc.save());
}

export async function onePagePdf(label: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText(label, { x: 48, y: 720, size: 18, font });
  return Buffer.from(await doc.save());
}

export const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
