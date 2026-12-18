import { readFile } from "node:fs/promises";
import sharp from "sharp";
import type { CvDocument } from "../src/lib/cv";
import type { CvPdfAssets } from "../src/lib/cv-pdf";

// Node-side counterpart of the browser's circular canvas crop, for PDF verification.
export async function cvPdfAssets(data: CvDocument, base: string): Promise<CvPdfAssets> {
  const [regular, semibold, background] = await Promise.all([readFile("public/fonts/BeVietnamPro-Regular.ttf"), readFile("public/fonts/BeVietnamPro-SemiBold.ttf"), readFile("public/cv/ambient.png")]);
  let portrait: Uint8Array | undefined;
  if (data.portrait) {
    const response = await fetch(new URL(data.portrait.url, base));
    if (!response.ok) throw new Error("Could not fetch the CV profile thumbnail.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    const metadata = await sharp(bytes).metadata();
    if (!metadata.width || !metadata.height) throw new Error("Invalid CV portrait dimensions.");
    const side = Math.min(metadata.width, metadata.height);
    const left = Math.floor((metadata.width - side) * Math.max(0, Math.min(1, data.portrait.focalX)));
    const top = Math.floor((metadata.height - side) * Math.max(0, Math.min(1, data.portrait.focalY)));
    const mask = Buffer.from('<svg width="400" height="400"><circle cx="200" cy="200" r="200" fill="white"/></svg>');
    portrait = await sharp(bytes).extract({ left, top, width: side, height: side }).resize(400, 400).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  }
  return { regular, semibold, background, portrait };
}
