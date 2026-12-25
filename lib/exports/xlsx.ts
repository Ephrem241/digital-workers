import writeXlsxFile, { type Cell } from "write-excel-file/node";
import type { CellType, CellValue, ReportFile } from "../admin-report-tables.ts";
import type { ChartView } from "../admin-dashboard.ts";
import { ADMIN_TEXT } from "../constants.ts";
import { SANTIM_PER_BIRR } from "../pricing.ts";

const t = ADMIN_TEXT.reports.file;

/** Excel has no time zones, so this is the Ethiopian wall clock written as if it were UTC. */
export function ethiopianWallClock(iso: string): Date | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    dateStyle: "short",
    timeStyle: "medium",
    hourCycle: "h23",
  }).formatToParts(ms);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")));
}

const STEP_FORMAT: Record<ChartView, string> = { day: "d mmm yyyy", week: "d mmm yyyy", month: "mmm yyyy", year: "yyyy" };

/** Numbers and dates are real ones, so they can be summed. Text is always text, never a formula. */
function cell(type: CellType, value: CellValue, view: ChartView): Cell {
  if (value === null || value === "") return null;
  if (typeof value === "string") {
    const date = type === "step" ? new Date(`${value}T00:00:00Z`) : type === "datetime" ? ethiopianWallClock(value) : null;
    return date
      ? { value: date, type: Date, format: type === "step" ? STEP_FORMAT[view] : "d mmm yyyy hh:mm" }
      : { value, type: String };
  }
  switch (type) {
    case "etb":
      return { value: value / SANTIM_PER_BIRR, type: Number, format: "#,##0.00" };
    case "percent":
      return { value: value / 100, type: Number, format: "0.0%" };
    case "change":
      return { value: value / 100, type: Number, format: "+0%;-0%;0%" };
    default:
      return { value, type: Number, format: Number.isInteger(value) ? "#,##0" : "0.00" };
  }
}

const head = (value: string): Cell => ({ value, type: String, fontWeight: "bold" });
const text = (value: string): Cell => ({ value, type: String });
const etb = (label: string, type: CellType) => (type === "etb" ? t.etb(label) : label);

/** A Summary sheet with the figures and a Data sheet with the table. */
export async function reportXlsx(file: ReportFile): Promise<Buffer> {
  const { table } = file;
  const summary: Cell[][] = [
    [{ value: file.title, type: String, fontWeight: "bold", fontSize: 14 }],
    [head(t.period), text(file.period)],
    [head(t.before), text(file.before)],
    [head(t.created), text(t.createdAt(file.createdAt))],
    [head(t.filters), text(file.filters.map((f) => `${f.label}: ${f.value}`).join(", ") || t.noFilters)],
    [],
    [head(t.figure), head(t.value), head(t.previous), head(ADMIN_TEXT.reports.columns.change)],
    ...file.figures.map((f) => [
      text(etb(f.label, f.type)),
      cell(f.type, f.current, table.view),
      cell(f.type, f.previous, table.view),
      cell("change", f.change, table.view),
    ]),
  ];
  const data: Cell[][] = [
    table.columns.map((c) => head(etb(c.label, c.type))),
    ...table.rows.map((row) => row.map((v, i) => cell(table.columns[i].type, v, table.view))),
  ];
  return writeXlsxFile([
    { sheet: t.summary, data: summary, columns: [{ width: 30 }, { width: 44 }, { width: 20 }, { width: 12 }] },
    { sheet: t.data, data, stickyRowsCount: 1, columns: table.columns.map((c) => ({ width: c.type === "text" ? 26 : 18 })) },
  ]).toBuffer();
}
