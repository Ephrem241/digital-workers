/**
 * Pure helpers for the admin reports: filters, URLs, mapping the JSON of
 * `admin_report` and the rates shown on the page and in exported files. No
 * Supabase or Next.js imports, so this file can be unit-tested directly.
 *
 * What counts as revenue, a purchase or an active customer is decided in
 * supabase/migrations/0019_admin_reports.sql.
 */

import { pageFromParam, type PaymentStatus } from "./account.ts";
import { parseDay, percentChange, type ChartView, type Period, VIEWS } from "./admin-dashboard.ts";
import { paymentStatusFromParam, periodParams } from "./admin-payments.ts";

/* ------------------------------------------------------------------------- */
/* Filters and URLs                                                          */
/* ------------------------------------------------------------------------- */

export const REPORTS = ["overview", "revenue", "workers", "customers", "categories", "payments"] as const;
export type ReportType = (typeof REPORTS)[number];

export const REPORT_FORMATS = ["pdf", "xlsx", "csv"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const WORKER_SORTS = ["revenue", "purchases", "views", "favourites"] as const;
export type ReportWorkerSort = (typeof WORKER_SORTS)[number];

export type ReportFilters = {
  report: ReportType;
  /** Category and location slugs and a provider code. The database compares them, so an unknown one finds nothing. */
  category: string | null;
  location: string | null;
  provider: string | null;
  /** Payments report only. */
  status: PaymentStatus | null;
  /** Workers report only. */
  sort: ReportWorkerSort;
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function code(raw: string | string[] | undefined, pattern: RegExp): string | null {
  const value = first(raw) ?? "";
  return pattern.test(value) ? value : null;
}
// The database accepts the same characters, because these end up in the audit log.
const SLUG = /^[a-z0-9-]{1,60}$/;
const PROVIDER = /^[a-z0-9_-]{1,40}$/;

export const reportFromParam = (v: unknown): ReportType => REPORTS.find((r) => r === v) ?? "overview";
export const formatFromParam = (v: unknown): ReportFormat | null => REPORT_FORMATS.find((f) => f === v) ?? null;

/** Read the filters from the URL or a form. Anything invalid is left out. */
export function readReportFilters(raw: RawParams): ReportFilters {
  const report = reportFromParam(first(raw.report));
  return {
    report,
    category: code(raw.category, SLUG),
    location: code(raw.location, SLUG),
    provider: code(raw.provider, PROVIDER),
    status: report === "payments" ? paymentStatusFromParam(raw.status) : null,
    sort: (report === "workers" && WORKER_SORTS.find((s) => s === first(raw.sort))) || "revenue",
    page: report === "workers" || report === "payments" ? pageFromParam(raw.page) : 1,
  };
}

/** Is the report showing less than everything? Sorting and paging do not count. */
export function hasReportFilters(f: ReportFilters): boolean {
  return Boolean(f.category || f.location || f.provider || f.status);
}

/** The filters as URL parameters, without the defaults. */
export function reportFilterParams(f: ReportFilters): Record<string, string> {
  return {
    ...(f.report !== "overview" && { report: f.report }),
    ...(f.category && { category: f.category }),
    ...(f.location && { location: f.location }),
    ...(f.provider && { provider: f.provider }),
    ...(f.status && { status: f.status }),
    ...(f.sort !== "revenue" && { sort: f.sort }),
    ...(f.page > 1 && { page: String(f.page) }),
  };
}

/**
 * Link to a report with some choices changed. The period stays, every change
 * starts at page 1, and another report drops the status and sort it lacks.
 */
export function reportHref(path: string, period: Period, filters: ReportFilters, changes: Partial<ReportFilters> = {}): string {
  const next = { ...filters, page: 1, ...changes };
  if (next.report !== "payments") next.status = null;
  if (next.report !== "workers") next.sort = "revenue";
  const q = new URLSearchParams({ ...periodParams(period), ...reportFilterParams(next) }).toString();
  return q ? `${path}?${q}` : path;
}

export const NO_REPORT_FILTERS = { category: null, location: null, provider: null, status: null } as const;

/** What the export form sends: exact dates, so a file never covers another day than the page. */
export function exportParams(period: Period, f: ReportFilters): Record<string, string> {
  return {
    range: "custom",
    from: period.from,
    to: period.to,
    view: period.view,
    ...reportFilterParams({ ...f, page: 1 }),
  };
}

export type FilterOption = { value: string; label: string };
export type ReportFilterOptions = { categories: FilterOption[]; locations: FilterOption[]; providers: FilterOption[] };

/* ------------------------------------------------------------------------- */
/* Figures                                                                   */
/* ------------------------------------------------------------------------- */

export type Pair = { current: number; previous: number };

export type ReportFigures = {
  /** In santim. */
  revenue: Pair;
  purchases: Pair;
  /** The prices of those purchases together, in santim. */
  purchaseValue: Pair;
  customers: Pair;
  workers: Pair;
  /** null when a provider is chosen: a profile view has no provider. */
  conversion: { purchases: number; views: number; previousPurchases: number; previousViews: number } | null;
  /** The first day views were counted, or null before the first one. */
  viewsSince: string | null;
};

export type ReportPoint = {
  date: string;
  revenue: number;
  purchases: number;
  purchaseValue: number;
  transactions: number;
  successful: number;
  failed: number;
  cancelled: number;
  customers: number;
  workers: number;
};

type Measured = { views: number; countedPurchases: number };

export type CategoryLine = Measured & {
  /** null for workers that were deleted. */
  slug: string | null;
  name: string | null;
  active: boolean;
  revenue: number;
  previousRevenue: number;
  purchases: number;
};
export type LocationLine = Measured & { slug: string; name: string; revenue: number; purchases: number };
export type ProviderLine = {
  code: string;
  name: string;
  payments: number;
  successful: number;
  failed: number;
  cancelled: number;
  pending: number;
  revenue: number;
};
export type WorkerLine = Measured & {
  /** null when the worker was deleted; then there is no name either. */
  id: string | null;
  name: string | null;
  profession: string;
  photoKey: string | null;
  category: string;
  location: string;
  favourites: number;
  purchases: number;
  revenue: number;
};
export type PaymentLine = {
  id: string;
  createdAt: string;
  reference: string;
  workerName: string | null;
  provider: string;
  amountSantim: number;
  status: PaymentStatus;
};
export type PaymentCounts = {
  transactions: number;
  previousTransactions: number;
  successful: number;
  refunded: number;
  failed: number;
  cancelled: number;
  pending: number;
};
export type CustomerFigures = {
  active: Pair;
  buyers: Pair;
  returning: Pair;
  retained: number;
  purchases: number;
  /** Buyers with 1, 2, 3, 4 and 5 or more purchases. */
  frequency: number[];
};

type Overview = {
  report: "overview";
  series: ReportPoint[];
  categories: CategoryLine[];
  providers: ProviderLine[];
  topRevenue: WorkerLine[];
};
/** Each report carries only what its page shows. */
export type Report = { figures: ReportFigures } & (
  | Overview
  | { report: "revenue"; series: ReportPoint[] }
  | {
      report: "workers";
      categories: CategoryLine[];
      locations: LocationLine[];
      topPurchased: WorkerLine[];
      topViewed: WorkerLine[];
      topFavourited: WorkerLine[];
    }
  | { report: "customers"; series: ReportPoint[]; customers: CustomerFigures }
  | { report: "categories"; categories: CategoryLine[] }
  | { report: "payments"; series: ReportPoint[]; providers: ProviderLine[]; counts: PaymentCounts }
);
export type ReportOf<T extends ReportType> = Extract<Report, { report: T }>;

/** part out of whole in percent, or null when there is nothing to measure. */
export function rate(part: number, whole: number): number | null {
  return whole > 0 ? (part / whole) * 100 : null;
}

export const conversionOf = (x: Measured) => rate(x.countedPurchases, x.views);

/** Santim per purchase, rounded, or null without purchases. */
export function averageValue(value: number, purchases: number): number | null {
  return purchases > 0 ? Math.round(value / purchases) : null;
}

/** A figure that can be missing, for this period and the one before. */
export type MaybePair = { current: number | null; previous: number | null };

export function averageValuePair(f: ReportFigures): MaybePair {
  return {
    current: averageValue(f.purchaseValue.current, f.purchases.current),
    previous: averageValue(f.purchaseValue.previous, f.purchases.previous),
  };
}

export function conversionPair(f: ReportFigures): MaybePair {
  const c = f.conversion;
  return c
    ? { current: rate(c.purchases, c.views), previous: rate(c.previousPurchases, c.previousViews) }
    : { current: null, previous: null };
}

/** Change in whole percent, or null when either side is missing or the earlier one is zero. */
export function changeOf(p: MaybePair): number | null {
  return p.current === null || p.previous === null ? null : percentChange(p.current, p.previous);
}

/** Each step against the one before it. The first has nothing to compare with. */
export function stepChanges(values: readonly number[]): (number | null)[] {
  return values.map((v, i) => (i === 0 ? null : percentChange(v, values[i - 1])));
}

/** "+20%", "-5%" or "0%"; a dash without a change. */
export function signedPercent(change: number | null): string {
  if (change === null) return "–";
  return `${change > 0 ? "+" : ""}${change.toLocaleString("en-US")}%`;
}

/* ------------------------------------------------------------------------- */
/* Mapping the JSON                                                          */
/* ------------------------------------------------------------------------- */

type Json = Record<string, unknown>;

/** Thrown for anything unexpected, so the page shows an error, not a wrong total. */
class BadReport extends Error {}

function obj(v: unknown): Json {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new BadReport();
  return v as Json;
}
function list<T>(v: unknown, map: (o: Json) => T): T[] {
  if (!Array.isArray(v)) throw new BadReport();
  return v.map((x) => map(obj(x)));
}
function whole(v: unknown): number {
  const n = typeof v === "number" || (typeof v === "string" && v !== "") ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n < 0) throw new BadReport();
  return n;
}
const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
function required(v: unknown): string {
  const s = text(v);
  if (s === null) throw new BadReport();
  return s;
}
const pair = (v: unknown): Pair => ({ current: whole(obj(v).current), previous: whole(obj(v).previous) });
const measured = (o: Json): Measured => ({ views: whole(o.views), countedPurchases: whole(o.counted_purchases) });

function figures(v: unknown): ReportFigures {
  const o = obj(v);
  const c = o.conversion == null ? null : obj(o.conversion);
  return {
    revenue: pair(o.revenue),
    purchases: pair(o.purchases),
    purchaseValue: pair(o.purchase_value),
    customers: pair(o.customers),
    workers: pair(o.workers),
    conversion: c && {
      purchases: whole(c.purchases),
      views: whole(c.views),
      previousPurchases: whole(c.previous_purchases),
      previousViews: whole(c.previous_views),
    },
    viewsSince: parseDay(o.views_since),
  };
}

const point = (o: Json): ReportPoint => ({
  date: required(o.date),
  revenue: whole(o.revenue),
  purchases: whole(o.purchases),
  purchaseValue: whole(o.purchase_value),
  transactions: whole(o.transactions),
  successful: whole(o.successful),
  failed: whole(o.failed),
  cancelled: whole(o.cancelled),
  customers: whole(o.customers),
  workers: whole(o.workers),
});

const category = (o: Json): CategoryLine => ({
  slug: text(o.slug),
  name: text(o.name),
  active: o.active === true,
  revenue: whole(o.revenue),
  previousRevenue: whole(o.previous_revenue),
  purchases: whole(o.purchases),
  ...measured(o),
});

const location = (o: Json): LocationLine => ({
  slug: required(o.slug),
  name: text(o.name) ?? required(o.slug),
  revenue: whole(o.revenue),
  purchases: whole(o.purchases),
  ...measured(o),
});

const provider = (o: Json): ProviderLine => ({
  code: required(o.code),
  name: text(o.name) ?? required(o.code),
  payments: whole(o.payments),
  successful: whole(o.successful),
  failed: whole(o.failed),
  cancelled: whole(o.cancelled),
  pending: whole(o.pending),
  revenue: whole(o.revenue),
});

const worker = (o: Json): WorkerLine => ({
  id: text(o.worker_id),
  name: text(o.display_name),
  profession: text(o.profession) ?? "",
  photoKey: text(o.photo_key),
  category: text(o.category_name) ?? "",
  location: text(o.location) ?? "",
  favourites: whole(o.favourites),
  purchases: whole(o.purchases),
  revenue: whole(o.revenue_santim),
  ...measured(o),
});

const payment = (o: Json): PaymentLine => {
  const status = paymentStatusFromParam(o.status);
  if (!status) throw new BadReport();
  return {
    id: required(o.payment_id),
    createdAt: required(o.created_at),
    reference: required(o.reference),
    workerName: text(o.worker_name),
    provider: required(o.provider_name),
    amountSantim: whole(o.amount_santim),
    status,
  };
};

function counts(v: unknown): PaymentCounts {
  const o = obj(v);
  return {
    transactions: whole(o.transactions),
    previousTransactions: whole(o.previous_transactions),
    successful: whole(o.successful),
    refunded: whole(o.refunded),
    failed: whole(o.failed),
    cancelled: whole(o.cancelled),
    pending: whole(o.pending),
  };
}

function customers(v: unknown): CustomerFigures {
  const o = obj(v);
  if (!Array.isArray(o.frequency) || o.frequency.length !== 5) throw new BadReport();
  return {
    active: pair(o.active),
    buyers: pair(o.buyers),
    returning: pair(o.returning),
    retained: whole(o.retained),
    purchases: whole(o.purchases),
    frequency: o.frequency.map(whole),
  };
}

/** null instead of an exception, for anything that is not what we expect. */
function safely<T>(read: () => T): T | null {
  try {
    return read();
  } catch (error) {
    if (error instanceof BadReport) return null;
    throw error;
  }
}

/** Map `admin_report`. null when any part is missing or not a figure. */
export function reportFromJson(report: ReportType, json: unknown): Report | null {
  return safely((): Report => {
    const o = obj(json);
    const f = figures(o.figures);
    switch (report) {
      case "overview":
        return {
          report,
          figures: f,
          series: list(o.series, point),
          categories: list(o.categories, category),
          providers: list(o.providers, provider),
          topRevenue: list(o.top_revenue, worker),
        };
      case "revenue":
        return { report, figures: f, series: list(o.series, point) };
      case "workers":
        return {
          report,
          figures: f,
          categories: list(o.categories, category),
          locations: list(o.locations, location),
          topPurchased: list(o.top_purchased, worker),
          topViewed: list(o.top_viewed, worker),
          topFavourited: list(o.top_favourited, worker),
        };
      case "customers":
        return { report, figures: f, series: list(o.series, point), customers: customers(o.customers) };
      case "categories":
        return { report, figures: f, categories: list(o.categories, category) };
      case "payments":
        return {
          report,
          figures: f,
          series: list(o.series, point),
          providers: list(o.providers, provider),
          counts: counts(o.counts),
        };
    }
  });
}

/** A row of `admin_report_workers` or `admin_report_payments`; both count all rows in total_count. */
export type CountedRow = Json & { total_count: number | string };

export const workerLinesFromRows = (rows: unknown) => safely(() => list(rows, worker));
export const paymentLinesFromRows = (rows: unknown) => safely(() => list(rows, payment));

/** Map `admin_report_filters`. */
export function filterOptionsFromJson(json: unknown): ReportFilterOptions | null {
  const option = (o: Json): FilterOption => ({ value: required(o.value), label: text(o.label) ?? required(o.value) });
  return safely(() => {
    const o = obj(json);
    return { categories: list(o.categories, option), locations: list(o.locations, option), providers: list(o.providers, option) };
  });
}

/* ------------------------------------------------------------------------- */
/* Earlier exports                                                           */
/* ------------------------------------------------------------------------- */

export type ReportExport = {
  id: number;
  at: string;
  /** null when that account was deleted. */
  by: string | null;
  format: ReportFormat;
  period: Period;
  filters: ReportFilters;
};

/** Map a row of `admin_list_report_exports`. null for one this version cannot repeat. */
export function reportExportFromRow(row: Json): ReportExport | null {
  const d = (row.details && typeof row.details === "object" ? row.details : {}) as Record<string, string | undefined>;
  const format = formatFromParam(d.format);
  const from = parseDay(d.from);
  const to = parseDay(d.to);
  const view = VIEWS.find((v): v is ChartView => v === d.view);
  const at = text(row.exported_at);
  if (!format || !from || !to || !view || !at || !REPORTS.some((r) => r === d.report)) return null;
  return {
    id: Number(row.id),
    at,
    by: text(row.actor_name),
    format,
    period: { range: "custom", from, to, view },
    filters: readReportFilters({ ...d, status: d.payment_status, page: undefined }),
  };
}
