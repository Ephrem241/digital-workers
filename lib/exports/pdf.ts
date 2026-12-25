import path from "node:path";
import PDFDocument from "pdfkit";
import { formatCell, type ReportFile } from "../admin-report-tables.ts";
import { ADMIN_TEXT } from "../constants.ts";

const t = ADMIN_TEXT.reports.file;

// The tokens of app/globals.css; a PDF cannot read CSS variables.
const COLOUR = {
  navy: "#0B2345",
  green: "#07864B",
  greenBright: "#10B981",
  text: "#1F2937",
  muted: "#64748B",
  border: "#E2E8F0",
  tint: "#E6F7F1",
  white: "#FFFFFF",
};

const FONT_DIR = path.join(process.cwd(), "lib", "exports", "fonts");
type Face = "body" | "bold";

/** Manrope has no Ethiopic letters, so those runs use Noto Sans Ethiopic. */
const ETHIOPIC = /[\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]+/g;
type Run = { text: string; ethiopic: boolean };
export function splitScripts(value: string): Run[] {
  const runs: Run[] = [];
  let at = 0;
  for (const m of value.matchAll(ETHIOPIC)) {
    if (m.index > at) runs.push({ text: value.slice(at, m.index), ethiopic: false });
    runs.push({ text: m[0], ethiopic: true });
    at = m.index + m[0].length;
  }
  if (at < value.length) runs.push({ text: value.slice(at), ethiopic: false });
  return runs;
}

const MARGIN = 40;
const FOOTER = 30;

class Page {
  readonly doc: PDFKit.PDFDocument;
  y = MARGIN;

  constructor(file: ReportFile, landscape: boolean) {
    this.doc = new PDFDocument({
      size: "A4",
      layout: landscape ? "landscape" : "portrait",
      // Text is placed by hand, so pdfkit must never start a page itself.
      margin: 0,
      bufferPages: true,
      info: { Title: `${file.title}, ${file.period}`, Author: t.brand },
      lang: "en",
    });
    this.doc.registerFont("body", path.join(FONT_DIR, "Manrope-Regular.ttf"));
    this.doc.registerFont("bold", path.join(FONT_DIR, "Manrope-Bold.ttf"));
    this.doc.registerFont("ethiopic", path.join(FONT_DIR, "NotoSansEthiopic-Regular.ttf"));
  }

  get width() {
    return this.doc.page.width - 2 * MARGIN;
  }
  get bottom() {
    return this.doc.page.height - MARGIN - FOOTER;
  }

  measure(value: string, face: Face, size: number): number {
    return splitScripts(value).reduce(
      (n, r) => n + this.doc.font(r.ethiopic ? "ethiopic" : face).fontSize(size).widthOfString(r.text),
      0,
    );
  }

  /** Lines that fit the width. A word that is too long, such as a reference, is cut. */
  wrap(value: string, width: number, face: Face, size: number): string[] {
    const lines: string[] = [];
    let line = "";
    for (let word of value.split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (this.measure(joined, face, size) <= width) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      while (this.measure(word, face, size) > width && word.length > 1) {
        let end = word.length - 1;
        while (end > 1 && this.measure(word.slice(0, end), face, size) > width) end--;
        lines.push(word.slice(0, end));
        word = word.slice(end);
      }
      line = word;
    }
    if (line || lines.length === 0) lines.push(line);
    return lines;
  }

  /** One line of text at a place; `right` ends it at x. */
  write(value: string, x: number, y: number, { face = "body", size = 9, colour = COLOUR.text, right = false }: { face?: Face; size?: number; colour?: string; right?: boolean } = {}) {
    let at = right ? x - this.measure(value, face, size) : x;
    for (const r of splitScripts(value)) {
      this.doc.font(r.ethiopic ? "ethiopic" : face).fontSize(size).fillColor(colour);
      // One baseline for both fonts.
      this.doc.text(r.text, at, y + size, { lineBreak: false, baseline: "alphabetic" });
      at += this.doc.widthOfString(r.text);
    }
  }

  newPage() {
    this.doc.addPage();
    this.y = MARGIN;
  }

  /** The mark of components/layout/logo.tsx. */
  logo(x: number, y: number, size: number) {
    const d = this.doc;
    d.save().translate(x, y).scale(size / 48);
    d.circle(12, 13, 5.5).fill(COLOUR.green);
    d.circle(24, 9, 6).fill(COLOUR.navy);
    d.circle(36, 13, 5.5).fill(COLOUR.greenBright);
    d.path("M3 30c0-6 4.5-10 9-10s7 2 8 4l-3 14C9 37 3 34 3 30Z").fill(COLOUR.green);
    d.path("M45 30c0-6-4.5-10-9-10s-7 2-8 4l3 14c8-1 14-4 14-8Z").fill(COLOUR.greenBright);
    d.path("M14 26c0-6 4.5-10 10-10s10 4 10 10v8c0 6-4.5 10-10 10s-10-4-10-10v-8Z").fill(COLOUR.navy);
    d.path("m19 30 3.5 3.5L29.5 26").lineWidth(3).lineCap("round").lineJoin("round").stroke(COLOUR.white);
    d.restore();
  }
}

type PdfColumn = { label: string; right: boolean; weight: number };

/** A table whose header is repeated on every page. */
function drawTable(p: Page, columns: readonly PdfColumn[], rows: readonly (readonly string[])[], size: number) {
  const { doc } = p;
  const total = columns.reduce((n, c) => n + c.weight, 0);
  const pad = 6;
  const lineHeight = size * 1.4;
  let x = MARGIN;
  const cells = columns.map((c) => {
    const width = (c.weight / total) * p.width;
    const cell = { ...c, x, width, inner: width - 2 * pad };
    x += width;
    return cell;
  });
  const draw = (values: readonly string[], face: Face, colour: string, fill?: string) => {
    const lines = values.map((v, i) => p.wrap(v, cells[i].inner, face, size));
    const height = Math.max(...lines.map((l) => l.length)) * lineHeight + 2 * pad;
    if (p.y + height > p.bottom) {
      p.newPage();
      if (!fill) header();
    }
    if (fill) doc.rect(MARGIN, p.y, p.width, height).fill(fill);
    lines.forEach((cell, i) => {
      const c = cells[i];
      cell.forEach((text, n) =>
        p.write(text, c.right ? c.x + c.width - pad : c.x + pad, p.y + pad + n * lineHeight, { face, size, colour, right: c.right }),
      );
    });
    p.y += height;
    if (!fill) doc.moveTo(MARGIN, p.y).lineTo(MARGIN + p.width, p.y).lineWidth(0.5).stroke(COLOUR.border);
  };
  const header = () => draw(columns.map((c) => c.label), "bold", COLOUR.navy, COLOUR.tint);
  header();
  for (const row of rows) draw(row, "body", COLOUR.text);
}

/** A4, sideways for wide tables: title, period, filters, figures and the table. */
export function reportPdf(file: ReportFile): Promise<Buffer> {
  const { table } = file;
  const p = new Page(file, table.columns.length > 6);
  const { doc } = p;
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  p.logo(MARGIN, p.y, 32);
  p.write(t.brand, MARGIN + 40, p.y + 7, { face: "bold", size: 14, colour: COLOUR.navy });
  p.y += 50;
  p.write(file.title, MARGIN, p.y, { face: "bold", size: 20, colour: COLOUR.navy });
  p.y += 32;
  const facts = [
    [t.period, file.period],
    [t.before, file.before],
    [t.filters, file.filters.map((f) => `${f.label}: ${f.value}`).join(", ") || t.noFilters],
    [t.created, t.createdAt(file.createdAt)],
  ];
  for (const [label, value] of facts) {
    p.write(label, MARGIN, p.y, { colour: COLOUR.muted });
    for (const line of p.wrap(value, p.width - 90, "body", 9)) {
      p.write(line, MARGIN + 90, p.y);
      p.y += 14;
    }
  }
  p.y += 12;

  drawTable(
    p,
    [
      { label: t.figure, right: false, weight: 3 },
      { label: t.value, right: true, weight: 2 },
      { label: t.previous, right: true, weight: 2 },
      { label: ADMIN_TEXT.reports.columns.change, right: true, weight: 1 },
    ],
    file.figures.map((f) => [
      f.label,
      formatCell(f.type, f.current, table.view),
      formatCell(f.type, f.previous, table.view),
      formatCell("change", f.change, table.view),
    ]),
    9,
  );
  p.y += 20;

  if (table.rows.length === 0) {
    p.write(t.empty, MARGIN, p.y, { colour: COLOUR.muted });
  } else {
    const weight = { text: 1.6, step: 2, datetime: 1.5, etb: 1.3, count: 1, percent: 1, change: 0.9 };
    drawTable(
      p,
      table.columns.map((c) => ({ label: c.label, right: !["text", "step", "datetime"].includes(c.type), weight: weight[c.type] })),
      table.rows.map((row) => row.map((v, i) => formatCell(table.columns[i].type, v, table.view))),
      8,
    );
  }

  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i);
    const y = doc.page.height - MARGIN - 8;
    p.write(`${file.title}, ${file.period}`, MARGIN, y, { size: 8, colour: COLOUR.muted });
    p.write(t.page(i + 1, pages.count), MARGIN + p.width, y, { size: 8, colour: COLOUR.muted, right: true });
  }
  doc.end();
  return done;
}
