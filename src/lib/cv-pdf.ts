import { PDFDocument, PDFName, PDFString, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { CvDocument } from "./cv";

const A4: [number, number] = [595.28, 841.89];
const margin = 44;
const width = A4[0] - margin * 2;
const ink = rgb(.14, .12, .18);
const muted = rgb(.41, .37, .46);
const purple = rgb(.43, .28, .65);

// The same renderer runs in the browser and in PDF verification scripts.
// Generating on download avoids a browser/Chromium service on the server.
export async function createCvPdf(data: CvDocument, fonts: { regular: Uint8Array; semibold: Uint8Array }): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(fonts.regular, { subset: true });
  const semibold = await pdf.embedFont(fonts.semibold, { subset: true });
  const charset = new Set(regular.getCharacterSet());
  function clean(text: string) {
    return Array.from(text.normalize("NFC").replace(/[\x00-\x08\x0B-\x1F\x7F]/g, "").replace(/\t/g, " "))
      .map(char => char === "\n" || charset.has(char.codePointAt(0)!) ? char : "?").join("");
  }
  pdf.setTitle(`${data.name} - CV`);
  pdf.setAuthor(data.name);
  pdf.setSubject(data.headline);
  pdf.setLanguage("vi-VN");
  let page!: PDFPage;
  let y = 0;
  function newPage() {
    page = pdf.addPage(A4);
    page.drawRectangle({ x: 0, y: A4[1] - 6, width: A4[0], height: 6, color: purple });
    y = A4[1] - margin;
    if (pdf.getPageCount() > 1) {
      page.drawText(clean(data.name), { x: margin, y: y - 10, size: 10, font: semibold, color: ink });
      page.drawText("CV / MEDIA", { x: A4[0] - margin - 66, y: y - 10, size: 8, font: regular, color: muted });
      y -= 34;
    }
  }
  function ensure(height: number) { if (y - height < 50) newPage(); }
  function wrap(text: string, font: PDFFont, size: number, maxWidth = width) {
    const lines: string[] = [];
    for (const paragraph of clean(text).split("\n")) {
      let line = "";
      for (const word of paragraph.trim().split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= maxWidth) { line = next; continue; }
        if (line) { lines.push(line); line = ""; }
        for (const char of Array.from(word)) {
          if (font.widthOfTextAtSize(line + char, size) > maxWidth && line) { lines.push(line); line = ""; }
          line += char;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  function link(text: string, href: string, baseline: number, font: PDFFont, size: number) {
    if (!/^(https?:|mailto:|tel:)/i.test(href)) return;
    const annotation = pdf.context.obj({ Type: "Annot", Subtype: "Link", Rect: [margin, baseline - 2, margin + font.widthOfTextAtSize(text, size), baseline + size], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(href) } });
    page.node.addAnnot(pdf.context.register(annotation));
  }
  function text(value: string, options: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; href?: string; gap?: number } = {}) {
    const size = options.size ?? 9.5;
    const font = options.bold ? semibold : regular;
    for (const line of wrap(value, font, size)) {
      ensure(size * 1.5);
      const baseline = y - size;
      page.drawText(line, { x: margin, y: baseline, size, font, color: options.color ?? ink });
      if (options.href) link(line, options.href, baseline, font, size);
      y -= size * 1.5;
    }
    y -= options.gap ?? 0;
  }
  newPage();
  text(`${data.brand.toUpperCase()} / CREATIVE MEDIA`, { size: 8, bold: true, color: purple, gap: 14 });
  text(data.name, { size: 30, bold: true, gap: 0 });
  text(data.headline, { size: 12, color: purple, gap: 12 });
  for (const item of data.contact) text(`${item.label}: ${item.value}`, { size: 8.5, color: muted, href: item.href });
  text(`Portfolio: ${data.portfolioUrl.replace(/^https?:\/\//, "")}`, { size: 8.5, color: purple, href: data.portfolioUrl, gap: 14 });
  if (data.summary) text(data.summary, { size: 10, gap: 8 });
  function leadHeight(entry: CvDocument["sections"][number]["entries"][number]) {
    return (entry.title ? wrap(entry.title, semibold, 10).length * 15 + 2 : 0)
      + (entry.meta ? wrap(entry.meta, regular, 8.5).length * 12.75 + 3 : 0)
      + (entry.description ? Math.min(2, wrap(entry.description, regular, 9.5).length) * 14.25 : 0)
      + (entry.href ? 12 : 0) + 8;
  }
  for (const section of data.sections) {
    ensure(48 + (section.compact ? 20 : section.entries[0] ? leadHeight(section.entries[0]) : 0));
    y -= 12;
    page.drawLine({ start: { x: margin, y }, end: { x: A4[0] - margin, y }, thickness: .6, color: rgb(.85, .82, .9) });
    y -= 10;
    text(section.title.toLocaleUpperCase("vi-VN"), { size: 9, bold: true, color: purple, gap: 9 });
    for (const entry of section.entries) {
      if (section.compact) {
        text([entry.title, entry.description].filter(Boolean).join(": "), { size: 9.5, gap: 4 });
        continue;
      }
      ensure(leadHeight(entry));
      if (entry.title) text(entry.title, { bold: true, size: 10, gap: 2 });
      if (entry.meta) text(entry.meta, { size: 8.5, color: muted, gap: 3 });
      if (entry.description) text(entry.description, { size: 9.5 });
      if (entry.href) text("Xem dự án trên portfolio", { size: 8, href: entry.href, color: purple, gap: 1 });
      y -= 8;
    }
  }
  const pages = pdf.getPages();
  pages.forEach((item, index) => {
    item.drawLine({ start: { x: margin, y: 36 }, end: { x: A4[0] - margin, y: 36 }, thickness: .5, color: rgb(.88, .86, .91) });
    item.drawText("PHOTO / VIDEO / VISUAL STORYTELLING", { x: margin, y: 23, font: regular, size: 6.5, color: muted });
    const counter = `${index + 1} / ${pages.length}`;
    item.drawText(counter, { x: A4[0] - margin - regular.widthOfTextAtSize(counter, 7), y: 23, font: regular, size: 7, color: muted });
  });
  pdf.catalog.set(PDFName.of("ViewerPreferences"), pdf.context.obj({ DisplayDocTitle: true }));
  return pdf.save();
}

export async function downloadCv(data: CvDocument) {
  const responses = await Promise.all([fetch("/fonts/BeVietnamPro-Regular.ttf"), fetch("/fonts/BeVietnamPro-SemiBold.ttf")]);
  if (responses.some(response => !response.ok)) throw new Error("Chưa tải được font CV. Vui lòng thử lại.");
  const [regular, semibold] = await Promise.all(responses.map(async response => new Uint8Array(await response.arrayBuffer())));
  const bytes = await createCvPdf(data, { regular, semibold });
  const { cvFilename } = await import("./cv");
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = cvFilename(data.name);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
