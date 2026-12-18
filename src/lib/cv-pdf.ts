import { PDFDocument, PDFName, PDFString, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { cvSectionKind, type CvDocument } from "./cv";
import { contactIcon, cvIconPaths, type CvIconName } from "./cv-icons";

const A4: [number, number] = [595.28, 841.89];
const margin = 32;
const contentWidth = A4[0] - margin * 2;
const ink = rgb(.19, .16, .23);
const muted = rgb(.45, .40, .50);
const purple = rgb(.48, .34, .60);
const white = rgb(1, 1, 1);
type Section = CvDocument["sections"][number];
type Chip = { width: number; height: number; title: string[]; description: string[]; icon: CvIconName };
type Row = { text?: string; size?: number; bold?: boolean; muted?: boolean; href?: string; indent?: number; dot?: boolean; bullet?: boolean; keep?: boolean; height: number; chips?: Chip[] };
export interface CvPdfAssets { regular: Uint8Array; semibold: Uint8Array; portrait?: Uint8Array; background?: Uint8Array }

// Text and icons stay vector-based; only the soft background and portrait are raster.
export async function createCvPdf(data: CvDocument, assets: CvPdfAssets): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(assets.regular, { subset: true });
  const semibold = await pdf.embedFont(assets.semibold, { subset: true });
  const background = assets.background ? await pdf.embedPng(assets.background) : null;
  const portrait = assets.portrait ? await pdf.embedPng(assets.portrait) : null;
  const charset = new Set(regular.getCharacterSet());
  function clean(value: string) { return Array.from(value.normalize("NFC").replace(/[\x00-\x08\x0B-\x1F\x7F]/g, "").replace(/\t/g, " ")).map(char => char === "\n" || charset.has(char.codePointAt(0)!) ? char : "?").join(""); }
  function wrap(value: string, font: PDFFont, size: number, width: number) {
    const lines: string[] = [];
    for (const paragraph of clean(value).split("\n")) {
      let line = "";
      for (const word of paragraph.trim().split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
        if (line) { lines.push(line); line = ""; }
        for (const char of Array.from(word)) {
          if (font.widthOfTextAtSize(line + char, size) > width && line) { lines.push(line); line = ""; }
          line += char;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  pdf.setTitle(`${data.name} - CV`); pdf.setAuthor(data.name); pdf.setSubject(data.headline); pdf.setLanguage("vi-VN");
  let page!: PDFPage;
  let y = 0;
  function write(text: string, x: number, top: number, size = 9, bold = false, color = ink) { page.drawText(clean(text), { x, y: top - size, size, font: bold ? semibold : regular, color }); }
  function icon(name: CvIconName, x: number, top: number, size = 12) { page.drawSvgPath(cvIconPaths[name], { x, y: top, scale: size / 24, borderColor: purple, borderWidth: 1.6 }); }
  function link(text: string, href: string, x: number, top: number, size = 8, bold = false) {
    if (!/^(https?:|mailto:|tel:)/i.test(href)) return;
    const annotation = pdf.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, top - size - 2, x + (bold ? semibold : regular).widthOfTextAtSize(clean(text), size), top + 1], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(href) } });
    page.node.addAnnot(pdf.context.register(annotation));
  }
  function rounded(x: number, top: number, width: number, height: number, radius = 12, opacity = .64, shadow = true) {
    const r = Math.min(radius, height / 2, width / 2);
    const path = `M${r} 0 H${width-r} Q${width} 0 ${width} ${r} V${height-r} Q${width} ${height} ${width-r} ${height} H${r} Q0 ${height} 0 ${height-r} V${r} Q0 0 ${r} 0 Z`;
    if (shadow) page.drawSvgPath(path, { x: x + .5, y: top - 2, color: purple, opacity: .035 });
    page.drawSvgPath(path, { x, y: top, color: white, opacity, borderColor: white, borderWidth: .8, borderOpacity: .94 });
    if (width > 50) page.drawLine({ start: { x: x + r, y: top - 1 }, end: { x: x + width - r, y: top - 1 }, thickness: .4, color: white, opacity: .7 });
  }
  function newPage() {
    page = pdf.addPage(A4);
    if (background) page.drawImage(background, { x: 0, y: 0, width: A4[0], height: A4[1] });
    else page.drawRectangle({ x: 0, y: 0, width: A4[0], height: A4[1], color: rgb(.956, .944, .973) });
    y = A4[1] - margin;
    if (pdf.getPageCount() > 1) { write(data.name, margin + 4, y, 9, true, muted); y -= 24; }
  }
  newPage();
  const headerX = margin + 135;
  const headerWidth = contentWidth - 153;
  const nameLines = wrap(data.name, semibold, 27, headerWidth);
  const headlineLines = wrap(data.headline, regular, 10.5, headerWidth);
  const summaryLines = data.summary ? wrap(data.summary, regular, 8.5, headerWidth) : [];
  const contacts = [...data.contact, { label: "Portfolio", value: data.portfolioUrl.replace(/^https?:\/\//, ""), href: data.portfolioUrl }];
  const contactRows: { value: string; label: string; href?: string; x: number; row: number }[] = [];
  let contactX = 0, contactRow = 0;
  for (const item of contacts) {
    const lines = wrap(item.value, regular, 7, headerWidth - 16);
    for (const value of lines) {
      const required = regular.widthOfTextAtSize(value, 7) + 24;
      if (contactX && contactX + required > headerWidth) { contactRow++; contactX = 0; }
      contactRows.push({ ...item, value, x: contactX, row: contactRow });
      contactX += required;
    }
  }
  const headerHeight = Math.max(138, 18 + 12 + nameLines.length * 32 + headlineLines.length * 15 + (summaryLines.length ? 7 + summaryLines.length * 12 : 0) + 12 + (contactRows.length ? (contactRow + 1) * 15 : 0) + 18);
  rounded(margin, y, contentWidth, headerHeight, 16, .61);
  const portraitSize = 94;
  const portraitX = margin + 20;
  const portraitTop = y - 28;
  page.drawCircle({ x: portraitX + portraitSize / 2, y: portraitTop - portraitSize / 2, size: portraitSize / 2 + 4, color: white, opacity: .8, borderColor: white, borderWidth: 1 });
  if (portrait) page.drawImage(portrait, { x: portraitX, y: portraitTop - portraitSize, width: portraitSize, height: portraitSize });
  else {
    page.drawCircle({ x: portraitX + portraitSize / 2, y: portraitTop - portraitSize / 2, size: portraitSize / 2, color: rgb(.88, .83, .94) });
    const initials = data.name.trim().split(/\s+/).map(word => word[0]).slice(-2).join("");
    write(initials, portraitX + (portraitSize - semibold.widthOfTextAtSize(clean(initials), 27)) / 2, portraitTop - 31, 27, true, purple);
  }
  let hy = y - 18;
  write(`${data.brand.toUpperCase()} / CREATIVE MEDIA`, headerX, hy, 6.5, true, muted); hy -= 13;
  for (const line of nameLines) { write(line, headerX, hy, 27, true); hy -= 32; }
  for (const line of headlineLines) { write(line, headerX, hy, 10.5, false, purple); hy -= 15; }
  if (summaryLines.length) { hy -= 7; for (const line of summaryLines) { write(line, headerX, hy, 8.5, false, muted); hy -= 12; } }
  hy -= 12;
  for (const item of contactRows) {
    const top = hy - item.row * 15;
    icon(contactIcon(item.label), headerX + item.x, top + 1, 10);
    write(item.value, headerX + item.x + 15, top, 7, false, muted);
    if (item.href) link(item.value, item.href, headerX + item.x + 15, top, 7);
  }
  y -= headerHeight + 14;

  function rowsFor(section: Section, panelWidth: number): Row[] {
    const inner = panelWidth - 36;
    const kind = cvSectionKind(section);
    const timeline = kind === "experience";
    const rows: Row[] = [];
    if (kind === "skills" || kind === "tools") {
      let chips: Chip[] = [], used = 0;
      const flush = () => { if (chips.length) rows.push({ height: Math.max(...chips.map(chip => chip.height)) + 7, chips }); chips = []; used = 0; };
      for (const entry of section.entries) {
        const chipWidth = Math.min(inner, Math.max(semibold.widthOfTextAtSize(clean(entry.title), 8) + 36, entry.description ? 155 : 0));
        const title = wrap(entry.title, semibold, 8, chipWidth - 32);
        const description = entry.description ? wrap(entry.description, regular, 7, chipWidth - 32) : [];
        const chip = { width: chipWidth, height: 15 + title.length * 11 + description.length * 10, title, description, icon: entry.icon || "check" as CvIconName };
        if (used && used + chipWidth > inner) flush();
        chips.push(chip); used += chipWidth + 7;
      }
      flush();
      return rows;
    }
    const indent = timeline ? 16 : 0;
    function add(value: string, style: Partial<Row>, size = 8.5) {
      const font = style.bold ? semibold : regular;
      const lines = wrap(value, font, size, inner - indent - (style.bullet ? 9 : 0));
      lines.forEach((line, index) => rows.push({ text: line, size, indent: indent + (style.bullet ? 9 : 0), height: size * 1.5, ...style, dot: Boolean(style.dot && index === 0), bullet: Boolean(style.bullet && index === 0), keep: Boolean(style.keep || style.bold && index !== lines.length - 1) }));
    }
    for (const entry of section.entries) {
      if (entry.title) add(entry.title, { bold: true, dot: timeline, keep: Boolean(entry.meta || entry.description || entry.href) }, 9.5);
      if (entry.meta) add(entry.meta, { muted: true, keep: Boolean(entry.description || entry.href) }, 7.5);
      if (entry.description) {
        rows.push({ height: 4 });
        if (timeline) entry.description.split("\n").filter(line => line.trim()).forEach(line => add(line.replace(/^\s*[-•]\s*/, ""), { muted: true, bullet: true }));
        else add(entry.description, { muted: true });
      }
      if (entry.href) { rows.push({ height: 3 }); add("Xem dự án trên portfolio", { href: entry.href }, 7); }
      rows.push({ height: 12 });
    }
    if (rows.length) rows[rows.length - 1].height = 2;
    return rows;
  }
  function take(rows: Row[], start: number, available: number) {
    let end = start, height = 0;
    while (end < rows.length && height + rows[end].height <= available) { height += rows[end].height; end++; }
    // Keep an entry's heading and metadata with the first line of its body.
    if (end < rows.length) while (end > start && rows[end - 1].keep) { end--; height -= rows[end].height; }
    return { end, height };
  }
  function drawPanel(section: Section, rows: Row[], start: number, end: number, x: number, top: number, panelWidth: number, panelHeight: number) {
    rounded(x, top, panelWidth, panelHeight);
    const heading = `${section.title}${start ? " (tiếp)" : ""}`;
    write(heading, x + 18, top - 15, 12, true, purple);
    let ry = top - 42;
    const timeline = cvSectionKind(section) === "experience";
    if (timeline) page.drawLine({ start: { x: x + 21, y: ry - 4 }, end: { x: x + 21, y: top - panelHeight + 16 }, thickness: .6, color: purple, opacity: .35 });
    for (const row of rows.slice(start, end)) {
      if (row.chips) {
        let cx = x + 18;
        for (const chip of row.chips) {
          rounded(cx, ry, chip.width, chip.height, 7, .60, false);
          icon(chip.icon, cx + 8, ry - 8, 11);
          let cy = ry - 7;
          for (const line of chip.title) { write(line, cx + 25, cy, 8, true); cy -= 11; }
          for (const line of chip.description) { write(line, cx + 25, cy, 7, false, muted); cy -= 10; }
          cx += chip.width + 7;
        }
      } else if (row.text !== undefined) {
        const tx = x + 18 + (row.indent || 0);
        if (row.dot) page.drawCircle({ x: x + 21, y: ry - 5, size: 2.5, color: purple, opacity: .7, borderColor: white, borderWidth: .7 });
        if (row.bullet) page.drawCircle({ x: tx - 5, y: ry - 5, size: 1, color: muted });
        write(row.text, tx, ry, row.size, row.bold, row.href ? purple : row.muted ? muted : ink);
        if (row.href) link(row.text, row.href, tx, ry, row.size, row.bold);
      }
      ry -= row.height;
    }
  }
  function panel(section: Section) {
    const rows = rowsFor(section, contentWidth);
    let start = 0;
    while (start < rows.length) {
      if (y < 150) newPage();
      let chunk = take(rows, start, y - 48 - 56);
      if (chunk.end === start) { newPage(); chunk = take(rows, start, y - 48 - 56); }
      if (chunk.end === start) throw new Error("Nội dung CV quá dài để bố trí. Hãy rút gọn một mục.");
      const height = 56 + chunk.height;
      drawPanel(section, rows, start, chunk.end, margin, y, contentWidth, height);
      y -= height + 13; start = chunk.end;
      if (start < rows.length) newPage();
    }
  }
  const credentials = data.sections.filter(section => ["education", "certifications"].includes(cvSectionKind(section)));
  if (credentials.length === 2) {
    const columnWidth = (contentWidth - 14) / 2;
    const columns = credentials.map(section => ({ section, rows: rowsFor(section, columnWidth), start: 0 }));
    while (columns.some(column => column.start < column.rows.length)) {
      if (y < 165) newPage();
      const chunks = columns.map(column => take(column.rows, column.start, y - 48 - 56));
      if (chunks.every((chunk, index) => chunk.end === columns[index].start)) {
        if (y >= A4[1] - margin - 24) throw new Error("Một mục học vấn hoặc chứng chỉ quá dài để bố trí.");
        newPage(); continue;
      }
      const height = 56 + Math.max(...chunks.map(chunk => chunk.height));
      columns.forEach((column, index) => {
        const chunk = chunks[index];
        if (chunk.end > column.start) drawPanel(column.section, column.rows, column.start, chunk.end, margin + index * (columnWidth + 14), y, columnWidth, height);
        column.start = chunk.end;
      });
      y -= height + 13;
      if (columns.some(column => column.start < column.rows.length)) newPage();
    }
  } else if (credentials[0]) panel(credentials[0]);
  data.sections.filter(section => !credentials.includes(section)).forEach(panel);
  const pages = pdf.getPages();
  pages.forEach((item, index) => {
    page = item;
    write("PHOTO / VIDEO / VISUAL STORYTELLING", margin + 3, 27, 6, false, muted);
    const counter = `${index + 1} / ${pages.length}`;
    write(counter, A4[0] - margin - regular.widthOfTextAtSize(counter, 7), 27, 7, false, muted);
  });
  pdf.catalog.set(PDFName.of("ViewerPreferences"), pdf.context.obj({ DisplayDocTitle: true }));
  return pdf.save();
}

async function portraitPng(data: CvDocument): Promise<Uint8Array | undefined> {
  if (!data.portrait) return;
  const response = await fetch(data.portrait.url);
  if (!response.ok) throw new Error("Chưa tải được ảnh profile cho CV. Vui lòng thử lại.");
  const objectUrl = URL.createObjectURL(await response.blob());
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const canvas = document.createElement("canvas"); canvas.width = 400; canvas.height = 400;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Trình duyệt chưa hỗ trợ tạo ảnh CV.");
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const sx = (image.naturalWidth - side) * Math.max(0, Math.min(1, data.portrait.focalX));
    const sy = (image.naturalHeight - side) * Math.max(0, Math.min(1, data.portrait.focalY));
    context.beginPath(); context.arc(200, 200, 200, 0, Math.PI * 2); context.clip();
    context.drawImage(image, sx, sy, side, side, 0, 0, 400, 400);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Chưa tạo được ảnh chân dung CV.")), "image/png"));
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(objectUrl); }
}
export async function downloadCv(data: CvDocument) {
  const [responses, portrait] = await Promise.all([
    Promise.all([fetch("/fonts/BeVietnamPro-Regular.ttf"), fetch("/fonts/BeVietnamPro-SemiBold.ttf"), fetch("/cv/ambient.png")]),
    portraitPng(data),
  ]);
  if (responses.some(response => !response.ok)) throw new Error("Chưa tải được tài nguyên CV. Vui lòng thử lại.");
  const [regular, semibold, background] = await Promise.all(responses.map(async response => new Uint8Array(await response.arrayBuffer())));
  const bytes = await createCvPdf(data, { regular, semibold, background, portrait });
  const { cvFilename } = await import("./cv");
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = cvFilename(data.name);
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
