import type { NextRequest } from "next/server";
import { ethiopianToday, readPeriod } from "@/lib/admin-dashboard";
import { buildReportFile } from "@/lib/admin-report-tables";
import { formatFromParam, readReportFilters, type ReportFormat } from "@/lib/admin-reports";
import { ADMIN_TEXT } from "@/lib/constants";
import { reportCsv } from "@/lib/exports/csv";
import { reportPdf } from "@/lib/exports/pdf";
import { reportXlsx } from "@/lib/exports/xlsx";
import { isSameOrigin } from "@/lib/same-origin";
import { exportAdminReport } from "@/lib/services/admin";

const t = ADMIN_TEXT.reports.export;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const refuse = (status: number, message: string) => new Response(message, { status, headers });

const TYPES: Record<ReportFormat, string> = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
};

/**
 * One report as PDF, Excel or CSV, with the filters of the page (spec 0015).
 * POST, because every export is counted and logged. The database checks the
 * permission.
 */
export async function POST(request: NextRequest) {
  // Another site must not be able to start an export with the admin's cookies.
  if (!isSameOrigin(request.headers)) return refuse(403, ADMIN_TEXT.errors.forbidden);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse(400, ADMIN_TEXT.errors.invalid);
  }
  const raw = Object.fromEntries([...form].filter((e): e is [string, string] => typeof e[1] === "string"));
  const format = formatFromParam(raw.format);
  if (!format) return refuse(400, ADMIN_TEXT.errors.invalid);

  const now = new Date();
  const period = readPeriod(raw, ethiopianToday(now));
  const filters = readReportFilters(raw);
  const result = await exportAdminReport(period, filters, format);
  if (!result.ok) {
    if (result.reason === "signedOut") return refuse(401, t.signedOut);
    if (result.reason === "tooManyRows") return refuse(422, t.tooManyRows);
    const status = { forbidden: 403, tooManyRequests: 429 }[result.reason as string] ?? 500;
    return refuse(status, ADMIN_TEXT.errors[result.reason]);
  }

  const file = buildReportFile({ report: result.report, rows: result.rows, period, filters, options: result.options, now });
  const body = format === "csv" ? reportCsv(file) : new Uint8Array(await (format === "pdf" ? reportPdf(file) : reportXlsx(file)));
  return new Response(body, {
    headers: {
      ...headers,
      "Content-Type": TYPES[format],
      "Content-Disposition": `attachment; filename="${t.fileName(filters.report, period.from, period.to, format)}"`,
    },
  });
}
