import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import type { ReportFile } from "../admin-report-tables.ts";
import { reportCsv } from "./csv.ts";
import { reportPdf, splitScripts } from "./pdf.ts";
import { ethiopianWallClock, reportXlsx } from "./xlsx.ts";

const file: ReportFile = {
  title: "Worker Performance Report",
  period: "1 December 2026 to 25 December 2026",
  before: "6 November 2026 to 30 November 2026",
  createdAt: "25 Dec 2026, 12:00",
  filters: [{ label: "Location", value: "አዲስ አበባ Bole" }],
  figures: [
    { label: "Total Revenue", type: "etb", current: 1234550, previous: 0, change: null },
    { label: "Purchase Conversion", type: "percent", current: 12.5, previous: 10, change: 25 },
  ],
  table: {
    view: "day",
    columns: [
      { key: "worker", label: "Worker", type: "text" },
      { key: "date", label: "Date", type: "datetime" },
      { key: "revenue", label: "Revenue", type: "etb" },
      { key: "conversion", label: "Conversion", type: "percent" },
      { key: "change", label: "Change", type: "change" },
    ],
    rows: [
      ["=HYPERLINK(1)", "2026-12-24T21:30:00Z", 1234550, 12.34, -20],
      ["ሰላም አየለ, \"S\"", "2026-12-01T09:00:00Z", 0, null, null],
    ],
  },
};

/** The text of one file in a zip. */
function unzip(zip: Buffer, name: string): string {
  let at = zip.readUInt32LE(zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1")) + 16);
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const [method, size] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20)];
    const [nameLength, extra, comment, local] = [zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    if (zip.toString("utf8", at + 46, at + 46 + nameLength) === name) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const body = zip.subarray(start, start + size);
      return (method === 0 ? body : inflateRawSync(body)).toString("utf8");
    }
    at += 46 + nameLength + extra + comment;
  }
  throw new Error(`${name} is not in the file`);
}

test("csv: units in the heading, plain numbers, no formulas", () => {
  assert.deepEqual(reportCsv(file).split("\r\n"), [
    "\uFEFFWorker,Date,Revenue (ETB),Conversion (%),Change (%)",
    "'=HYPERLINK(1),\"25 Dec 2026, 00:30\",12345.50,12.3,-20",
    "\"ሰላም አየለ, \"\"S\"\"\",\"01 Dec 2026, 12:00\",0.00,,",
    "",
  ]);
});

test("xlsx: numbers and dates are real, names are text", async () => {
  const zip = await reportXlsx(file);
  const data = unzip(zip, "xl/worksheets/sheet2.xml");
  const strings = [...unzip(zip, "xl/sharedStrings.xml").matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]);
  assert.ok(!data.includes("<f>"), "no formulas");
  const cell = (ref: string) => new RegExp(`<c r="${ref}"([^>]*)>(?:<v>([^<]*)</v>)?`).exec(data);
  assert.match(cell("A2")![1], /t="s"/);
  assert.equal(strings[Number(cell("A2")![2])], "=HYPERLINK(1)");
  assert.equal(Number(cell("C2")![2]), 12345.5);
  assert.equal(Number(Number(cell("D2")![2]).toFixed(4)), 0.1234);
  assert.equal(Number(cell("E2")![2]), -0.2);
  // 25 December 2026, 00:30: days since 30 December 1899, as Excel counts them.
  const serial = (Date.UTC(2026, 11, 25, 0, 30) - Date.UTC(1899, 11, 30)) / 86_400_000;
  assert.ok(Math.abs(Number(cell("B2")![2]) - serial) < 1e-6);
  assert.match(unzip(zip, "xl/workbook.xml"), /name="Summary"[\s\S]*name="Data"/);
  assert.ok(strings.includes("Location: አዲስ አበባ Bole"));
});

test("ethiopian wall clock crosses midnight", () => {
  assert.equal(ethiopianWallClock("2026-12-31T21:30:00Z")?.toISOString(), "2027-01-01T00:30:00.000Z");
  assert.equal(ethiopianWallClock("x"), null);
});

test("pdf: Ethiopic runs are split out, and long tables get more pages", async () => {
  assert.deepEqual(splitScripts("ሰላም Bole ቤት"), [
    { text: "ሰላም", ethiopic: true },
    { text: " Bole ", ethiopic: false },
    { text: "ቤት", ethiopic: true },
  ]);
  const rows = Array.from({ length: 90 }, (_, i) => file.table.rows[i % 2]);
  const pdf = await reportPdf({ ...file, table: { ...file.table, rows } });
  assert.equal(pdf.toString("latin1", 0, 5), "%PDF-");
  const pages = pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length ?? 0;
  assert.ok(pages >= 3 && pages <= 6, `${pages} pages`);
  if (process.env.KEEP_PDF) writeFileSync(process.env.KEEP_PDF, pdf);
});
