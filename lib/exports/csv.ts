import type { CellType, CellValue, ReportFile } from "../admin-report-tables.ts";
import { formatCell } from "../admin-report-tables.ts";
import type { ChartView } from "../admin-dashboard.ts";
import { ADMIN_TEXT } from "../constants.ts";
import { toCsv } from "../csv.ts";
import { SANTIM_PER_BIRR } from "../pricing.ts";

const t = ADMIN_TEXT.reports.file;

/** The unit goes in the heading, so the cells are plain numbers. */
export function headingWithUnit(label: string, type: CellType): string {
  if (type === "etb") return t.etb(label);
  return type === "percent" || type === "change" ? t.percent(label) : label;
}

function cell(type: CellType, value: CellValue, view: ChartView): string | number {
  if (value === null) return "";
  if (typeof value === "string") return value && formatCell(type, value, view);
  if (type === "etb") return (value / SANTIM_PER_BIRR).toFixed(2);
  return type === "percent" ? Math.round(value * 10) / 10 : value;
}

/** The report's table as CSV. */
export function reportCsv({ table }: ReportFile): string {
  return toCsv(
    table.columns.map((c) => headingWithUnit(c.label, c.type)),
    table.rows.map((row) => row.map((v, i) => cell(table.columns[i].type, v, table.view))),
  );
}
