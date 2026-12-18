import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName } from "pdf-lib";
import { createCvPdf } from "../src/lib/cv-pdf";
import { buildCvDocument } from "../src/lib/cv";
import { defaultSettings } from "../src/lib/types";
import sharp from "sharp";

test("CV PDF embeds Vietnamese fonts, wraps long content, paginates A4 and adds project links", async () => {
  const [regular, semibold] = await Promise.all([readFile("public/fonts/BeVietnamPro-Regular.ttf"), readFile("public/fonts/BeVietnamPro-SemiBold.ttf")]);
  const data = buildCvDocument({ ...defaultSettings, name: "Anh Hà" }, [], "https://portfolio.example");
  data.sections.unshift({ title: "Kinh nghiệm làm việc", entries: Array.from({ length: 14 }, (_, index) => ({ title: `Vai trò ${index + 1}`, meta: "Media production · 2024 - Hiện tại", description: `${"Hình ảnh, thước phim & nội dung tiếng Việt. ".repeat(10)}\n${"longword".repeat(45)}`, href: "https://portfolio.example/work/sample" })) });
  const bytes = await createCvPdf(data, { regular, semibold });
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getTitle(), "Anh Hà - CV");
  assert.ok(pdf.getPageCount() > 2);
  for (const page of pdf.getPages()) {
    assert.ok(Math.abs(page.getWidth() - 595.28) < .01);
    assert.ok(Math.abs(page.getHeight() - 841.89) < .01);
  }
  assert.ok(pdf.getPages().some(page => page.node.has(PDFName.of("Annots"))));
});

test("glass CV embeds the portrait and background while long credential columns paginate", async () => {
  const [regular, semibold, background, portrait] = await Promise.all([
    readFile("public/fonts/BeVietnamPro-Regular.ttf"), readFile("public/fonts/BeVietnamPro-SemiBold.ttf"), readFile("public/cv/ambient.png"),
    sharp({ create: { width: 64, height: 64, channels: 4, background: "#d9c7ef" } }).png().toBuffer(),
  ]);
  const doc = buildCvDocument(defaultSettings, [], "https://portfolio.example");
  const entries = Array.from({ length: 12 }, (_, i) => ({ title: `Chương trình ${i + 1}`, meta: "Đơn vị đào tạo · 2020 - 2024", description: "Nội dung đào tạo và các sản phẩm đã thực hiện. ".repeat(12) }));
  doc.sections.unshift({ title: "Học vấn", entries }, { title: "Chứng chỉ & đào tạo", entries: entries.slice(0, 2) });
  const pdf = await PDFDocument.load(await createCvPdf(doc, { regular, semibold, background, portrait }));
  assert.ok(pdf.getPageCount() > 1);
  assert.ok(pdf.getPages().every(page => page.node.Resources()?.has(PDFName.of("XObject"))));
});
