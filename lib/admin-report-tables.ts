/**
 * The tables and figures of each report, as plain data. The page and the
 * exported files are both drawn from these, so they always match. No Supabase
 * or Next.js imports, so this file can be unit-tested directly.
 */

import { pointLabel, percentChange, shares, type ChartView, type Period, periodLabel, addDays, daysInPeriod } from "./admin-dashboard.ts";
import { formatDateTime, formatPercent, successRate } from "./admin-payments.ts";
import {
  averageValue,
  averageValuePair,
  changeOf,
  conversionOf,
  conversionPair,
  rate,
  signedPercent,
  stepChanges,
  type CategoryLine,
  type LocationLine,
  type MaybePair,
  type Pair,
  type PaymentLine,
  type ProviderLine,
  type Report,
  type ReportFilterOptions,
  type ReportFilters,
  type ReportPoint,
  type WorkerLine,
} from "./admin-reports.ts";
import { ADMIN_TEXT } from "./constants.ts";
import { formatEtb } from "./pricing.ts";

const t = ADMIN_TEXT.reports;
const c = t.columns;

/**
 * etb is in santim; percent and change run from 0 to 100; step is the first
 * day of a day, week, month or year; datetime is an ISO time.
 */
export type CellType = "text" | "step" | "datetime" | "etb" | "count" | "percent" | "change";
export type CellValue = string | number | null;
export type ReportColumn = { key: string; label: string; type: CellType };
export type ReportTable = {
  columns: ReportColumn[];
  rows: CellValue[][];
  /** The length of a step, when there is a step column. */
  view: ChartView;
};

/** A cell as people read it. "–" is "nothing to show", never zero. */
export function formatCell(type: CellType, value: CellValue, view: ChartView): string {
  if (value === null || value === "") return "–";
  if (typeof value === "string") {
    if (type === "step") return pointLabel(value, view);
    return type === "datetime" ? formatDateTime(value) : value;
  }
  if (type === "etb") return formatEtb(value);
  if (type === "percent") return formatPercent(value);
  if (type === "change") return signedPercent(value);
  return value.toLocaleString("en-US");
}

const col = (key: keyof typeof c, type: CellType): ReportColumn => ({ key, label: c[key], type });
const table = (columns: ReportColumn[], rows: CellValue[][], view: ChartView = "day"): ReportTable => ({ columns, rows, view });

export function overviewTable(series: readonly ReportPoint[], view: ChartView): ReportTable {
  return table(
    [col("period", "step"), col("revenue", "etb"), col("purchases", "count"), col("transactions", "count"), col("customers", "count"), col("workers", "count")],
    series.map((p) => [p.date, p.revenue, p.purchases, p.transactions, p.customers, p.workers]),
    view,
  );
}

export function revenueTable(series: readonly ReportPoint[], view: ChartView): ReportTable {
  const changes = stepChanges(series.map((p) => p.revenue));
  return table(
    [col("period", "step"), col("revenue", "etb"), col("change", "change"), col("purchases", "count"), col("averageValue", "etb")],
    series.map((p, i) => [p.date, p.revenue, changes[i], p.purchases, averageValue(p.purchaseValue, p.purchases)]),
    view,
  );
}

export function registrationsTable(series: readonly ReportPoint[], view: ChartView): ReportTable {
  const changes = stepChanges(series.map((p) => p.customers));
  return table(
    [col("period", "step"), col("customers", "count"), col("change", "change")],
    series.map((p, i) => [p.date, p.customers, changes[i]]),
    view,
  );
}

export function categoryName(x: Pick<CategoryLine, "name" | "active">): string {
  if (x.name === null) return t.other;
  return x.active ? x.name : `${x.name} (${t.inactive})`;
}

export function categoryTable(categories: readonly CategoryLine[]): ReportTable {
  const tenths = shares(categories.map((x) => x.revenue), 1000);
  return table(
    [col("category", "text"), col("revenue", "etb"), col("share", "percent"), col("change", "change"), col("purchases", "count"), col("views", "count"), col("conversion", "percent")],
    categories.map((x, i) => [
      categoryName(x),
      x.revenue,
      tenths[i] / 10,
      percentChange(x.revenue, x.previousRevenue),
      x.purchases,
      x.views,
      conversionOf(x),
    ]),
  );
}

export function locationTable(locations: readonly LocationLine[]): ReportTable {
  return table(
    [col("location", "text"), col("revenue", "etb"), col("purchases", "count"), col("views", "count"), col("conversion", "percent")],
    locations.map((x) => [x.name, x.revenue, x.purchases, x.views, conversionOf(x)]),
  );
}

export function providerTable(providers: readonly ProviderLine[]): ReportTable {
  return table(
    [col("provider", "text"), col("payments", "count"), col("successful", "count"), col("failed", "count"), col("cancelled", "count"), col("pending", "count"), col("successRate", "percent"), col("revenue", "etb")],
    providers.map((p) => [p.name, p.payments, p.successful, p.failed, p.cancelled, p.pending, successRate(p), p.revenue]),
  );
}

export function workerTable(workers: readonly WorkerLine[]): ReportTable {
  return table(
    [col("worker", "text"), col("profession", "text"), col("category", "text"), col("location", "text"), col("views", "count"), col("favourites", "count"), col("purchases", "count"), col("conversion", "percent"), col("revenue", "etb")],
    workers.map((w) => [w.name ?? t.deletedWorker, w.profession, w.category, w.location, w.views, w.favourites, w.purchases, conversionOf(w), w.revenue]),
  );
}

export function paymentTable(payments: readonly PaymentLine[]): ReportTable {
  return table(
    [col("date", "datetime"), col("reference", "text"), col("worker", "text"), col("provider", "text"), col("amount", "etb"), col("status", "text")],
    payments.map((p) => [
      p.createdAt,
      p.reference,
      p.workerName ?? t.deletedWorker,
      p.provider,
      p.amountSantim,
      ADMIN_TEXT.paymentStatuses[p.status] ?? p.status,
    ]),
  );
}

/* ------------------------------------------------------------------------- */
/* The figures at the top of a file                                          */
/* ------------------------------------------------------------------------- */

export type FileFigure = { label: string; type: CellType; current: CellValue; previous: CellValue; change: number | null };

function line(label: string, type: CellType, pair: Pair | MaybePair): FileFigure {
  return { label, type, ...pair, change: changeOf(pair) };
}
/** A figure without an earlier one. */
const only = (label: string, type: CellType, current: number | null): FileFigure => ({ label, type, current, previous: null, change: null });

export const averagePerBuyer = (x: { purchases: number; buyers: Pair }) =>
  x.buyers.current > 0 ? Math.round((x.purchases / x.buyers.current) * 100) / 100 : null;

export function reportFigures(r: Report): FileFigure[] {
  const f = r.figures;
  const g = t.figures;
  const revenue = line(g.revenue, "etb", f.revenue);
  const purchases = line(g.purchases, "count", f.purchases);
  const average = line(g.averageValue, "etb", averageValuePair(f));
  const conversion = line(g.conversion, "percent", conversionPair(f));
  switch (r.report) {
    case "overview":
      return [revenue, purchases, line(g.customers, "count", f.customers), line(g.workers, "count", f.workers), average, conversion];
    case "revenue":
      return [revenue, purchases, average];
    case "workers":
      return [revenue, purchases, line(g.workers, "count", f.workers), only(g.views, "count", f.conversion?.views ?? null), conversion];
    case "customers":
      return [
        line(g.customers, "count", f.customers),
        line(g.active, "count", r.customers.active),
        line(g.returning, "count", r.customers.returning),
        only(g.frequency, "count", averagePerBuyer(r.customers)),
        only(g.retention, "percent", rate(r.customers.retained, r.customers.buyers.previous)),
      ];
    case "categories":
      return [revenue, purchases, conversion];
    case "payments":
      return [
        line(g.confirmed, "etb", f.revenue),
        line(g.transactions, "count", { current: r.counts.transactions, previous: r.counts.previousTransactions }),
        only(g.successful, "count", r.counts.successful),
        only(g.failed, "count", r.counts.failed),
        only(g.cancelled, "count", r.counts.cancelled),
        only(g.pending, "count", r.counts.pending),
        only(g.successRate, "percent", successRate(r.counts)),
      ];
  }
}

/* ------------------------------------------------------------------------- */
/* A whole file                                                              */
/* ------------------------------------------------------------------------- */

export type ReportFile = {
  title: string;
  period: string;
  /** The period the changes are measured against. */
  before: string;
  /** "17 Dec 2026, 14:05", Ethiopian time. */
  createdAt: string;
  filters: { label: string; value: string }[];
  figures: FileFigure[];
  table: ReportTable;
};

/** The chosen filters in words. A code we no longer know is shown as it is. */
export function filterLabels(f: ReportFilters, options: ReportFilterOptions | null): { label: string; value: string }[] {
  const name = (list: keyof ReportFilterOptions, value: string) => options?.[list].find((o) => o.value === value)?.label ?? value;
  return [
    f.category && { label: t.filters.category, value: name("categories", f.category) },
    f.location && { label: t.filters.location, value: name("locations", f.location) },
    f.provider && { label: t.filters.provider, value: name("providers", f.provider) },
    f.status && { label: t.filters.status, value: ADMIN_TEXT.paymentStatuses[f.status] ?? f.status },
  ].filter((x) => !!x);
}

export function previousPeriod(p: Pick<Period, "from" | "to">): Pick<Period, "from" | "to"> {
  return { from: addDays(p.from, -daysInPeriod(p.from, p.to)), to: addDays(p.from, -1) };
}

/** The table a file holds: the long list for workers and payments, otherwise the report's own rows. */
export function mainTable(r: Report, rows: { workers?: WorkerLine[]; payments?: PaymentLine[] }, view: ChartView): ReportTable {
  switch (r.report) {
    case "overview":
      return overviewTable(r.series, view);
    case "revenue":
      return revenueTable(r.series, view);
    case "customers":
      return registrationsTable(r.series, view);
    case "categories":
      return categoryTable(r.categories);
    case "workers":
      return workerTable(rows.workers ?? []);
    case "payments":
      return paymentTable(rows.payments ?? []);
  }
}

export function buildReportFile({
  report,
  rows,
  period,
  filters,
  options,
  now,
}: {
  report: Report;
  rows: { workers?: WorkerLine[]; payments?: PaymentLine[] };
  period: Period;
  filters: ReportFilters;
  options: ReportFilterOptions | null;
  now: Date;
}): ReportFile {
  return {
    title: t.names[report.report],
    period: periodLabel(period),
    before: periodLabel(previousPeriod(period)),
    createdAt: formatDateTime(now.toISOString()),
    filters: filterLabels(filters, options),
    figures: reportFigures(report),
    table: mainTable(report, rows, period.view),
  };
}
