/**
 * Pure helpers for the admin dashboard: date ranges, comparisons, chart axes
 * and mapping the `admin_dashboard` JSON. No Supabase or Next.js imports, so
 * this file can be unit-tested directly.
 *
 * The figures themselves (what counts as revenue, which day a payment falls
 * on) are decided in supabase/migrations/0014_admin_roles_audit_analytics.sql.
 * Dates here are plain "YYYY-MM-DD" Ethiopian days.
 */

import { VERIFICATION_STATUSES } from "./admin.ts";
import type { VerificationStatus } from "../types/index.ts";

/* ------------------------------------------------------------------------- */
/* Date range and view                                                       */
/* ------------------------------------------------------------------------- */

export const RANGES = ["7d", "30d", "90d", "12m", "year"] as const;
export type RangePreset = (typeof RANGES)[number];
export type RangeKey = RangePreset | "custom";

export const VIEWS = ["day", "week", "month", "year"] as const;
export type ChartView = (typeof VIEWS)[number];

export type Period = { range: RangeKey; from: string; to: string; view: ChartView };

const DEFAULT_RANGE: RangePreset = "30d";
const FIRST_DAY = "2000-01-01";
/** The database refuses more points than this. */
export const MAX_POINTS = 400;

const DAY_MS = 86_400_000;
const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** A real calendar day, or null ("2026-02-30" is null). */
export function parseDay(raw: unknown): string | null {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const ms = toMs(raw);
  return Number.isNaN(ms) || fromMs(ms) !== raw ? null : raw;
}

export function addDays(day: string, days: number): string {
  return fromMs(toMs(day) + days * DAY_MS);
}

/** Number of days from `from` to `to`, both included. */
export function daysInPeriod(from: string, to: string): number {
  return Math.round((toMs(to) - toMs(from)) / DAY_MS) + 1;
}

/** Today in Ethiopia. */
export function ethiopianToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(now);
}

function presetStart(range: RangePreset, today: string): string {
  switch (range) {
    case "7d":
      return addDays(today, -6);
    case "30d":
      return addDays(today, -29);
    case "90d":
      return addDays(today, -89);
    case "12m": {
      // The day after the same date last year (29 February becomes 1 March).
      const [y, m, d] = today.split("-").map(Number);
      return fromMs(Date.UTC(y - 1, m - 1, d + 1));
    }
    case "year":
      return `${today.slice(0, 4)}-01-01`;
  }
}

/** A readable number of points for the length of the period. */
export function defaultView(days: number): ChartView {
  if (days <= 31) return "day";
  if (days <= 182) return "week";
  if (days <= 1830) return "month";
  return "year";
}

function pointsFor(view: ChartView, days: number): number {
  // One extra: a range can start in the middle of a week, month or year.
  return Math.ceil(days / { day: 1, week: 7, month: 28, year: 365 }[view]) + (view === "day" ? 0 : 1);
}

type RawParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Read range, from, to and view from the URL. Anything invalid falls back to
 * the last 30 days; a step that would draw too many points falls back to the
 * default step.
 */
export function readPeriod(raw: RawParams, today: string): Period {
  let range = (RANGES as readonly unknown[]).includes(one(raw.range)) ? (one(raw.range) as RangePreset) : DEFAULT_RANGE;
  let key: RangeKey = range;
  let from = presetStart(range, today);
  let to = today;

  if (one(raw.range) === "custom") {
    let a = parseDay(one(raw.from));
    let b = parseDay(one(raw.to));
    if (a && b) {
      if (a > b) [a, b] = [b, a];
      if (b > today) b = today;
      if (a > b) a = b;
      if (a < FIRST_DAY) a = FIRST_DAY;
      if (b < a) b = a;
      from = a;
      to = b;
      key = "custom";
    } else {
      range = DEFAULT_RANGE;
    }
  }

  const days = daysInPeriod(from, to);
  const asked = one(raw.view);
  const view =
    (VIEWS as readonly unknown[]).includes(asked) && pointsFor(asked as ChartView, days) <= MAX_POINTS
      ? (asked as ChartView)
      : defaultView(days);
  return { range: key, from, to, view };
}

/** Is this step allowed for the period? Steps that are not are shown disabled. */
export function viewAllowed(view: ChartView, period: Pick<Period, "from" | "to">): boolean {
  return pointsFor(view, daysInPeriod(period.from, period.to)) <= MAX_POINTS;
}

/** Other parameters of the page, kept when only the period changes. */
export type KeptParams = Readonly<Record<string, string>>;

/** Link to a range. The step is left out, so it follows the new length. */
export function rangeHref(path: string, range: RangePreset, keep: KeptParams = {}): string {
  const q = new URLSearchParams({ ...(range !== DEFAULT_RANGE && { range }), ...keep }).toString();
  return q ? `${path}?${q}` : path;
}

/** Link to the same range with another step. */
export function viewHref(path: string, period: Period, view: ChartView, keep: KeptParams = {}): string {
  const q = new URLSearchParams({ range: period.range });
  if (period.range === "custom") {
    q.set("from", period.from);
    q.set("to", period.to);
  }
  q.set("view", view);
  for (const [name, value] of Object.entries(keep)) q.set(name, value);
  return `${path}?${q}`;
}

/* ------------------------------------------------------------------------- */
/* Labels                                                                    */
/* ------------------------------------------------------------------------- */

const dayFormat = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });
const SHORT = dayFormat({ day: "2-digit", month: "short" });
const LONG = dayFormat({ day: "numeric", month: "long", year: "numeric" });
const MONTH = dayFormat({ month: "short", year: "numeric" });
const MONTH_LONG = dayFormat({ month: "long", year: "numeric" });

/** "10 Nov", "Nov 2026" or "2026", for the axis. */
export function axisLabel(day: string, view: ChartView): string {
  if (view === "year") return day.slice(0, 4);
  return (view === "month" ? MONTH : SHORT).format(toMs(day));
}

/** The full label of one point, for the tooltip and the table. */
export function pointLabel(day: string, view: ChartView): string {
  if (view === "year") return day.slice(0, 4);
  if (view === "month") return MONTH_LONG.format(toMs(day));
  return view === "week" ? `Week from ${LONG.format(toMs(day))}` : LONG.format(toMs(day));
}

/** "18 November 2026 to 17 December 2026". */
export function periodLabel(period: Pick<Period, "from" | "to">): string {
  const from = LONG.format(toMs(period.from));
  return period.from === period.to ? from : `${from} to ${LONG.format(toMs(period.to))}`;
}

/** Which points get an axis label: at most `max`, evenly spread, first included. */
export function labelIndexes(count: number, max: number): number[] {
  if (count <= 0) return [];
  const step = Math.max(1, Math.ceil((count - 1) / Math.max(1, max - 1)));
  const out: number[] = [];
  for (let i = 0; i < count; i += step) out.push(i);
  return out;
}

/** "just now", "5m ago", "3h ago", "2d ago", then the date. */
export function relativeTime(iso: string, now: Date): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor((now.getTime() - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / (24 * 60))}d ago`;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Addis_Ababa",
  }).format(then);
}

/* ------------------------------------------------------------------------- */
/* Figures                                                                   */
/* ------------------------------------------------------------------------- */

/**
 * Change against the period before, in whole percent. null when the earlier
 * period had nothing: growth from zero has no percentage.
 */
export function percentChange(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Whole percentages that add up to exactly 100 (largest remainder). Pass
 * 1000 as `whole` for tenths of a percent.
 */
export function shares(amounts: readonly number[], whole = 100): number[] {
  const total = amounts.reduce((a, b) => a + b, 0);
  if (total <= 0) return amounts.map(() => 0);
  const exact = amounts.map((a) => (a / total) * whole);
  const out = exact.map(Math.floor);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  let left = whole - out.reduce((a, b) => a + b, 0);
  for (const [, i] of order) {
    if (left-- <= 0) break;
    out[i] += 1;
  }
  return out;
}

export type SalesSlice = { category: string | null; amountSantim: number; percent: number };

/**
 * The three best selling categories and everything else as one "Other" slice
 * (category null). Deleted workers have no category, so they are in Other.
 */
export function salesSlices(sales: readonly { category: string | null; amountSantim: number }[]): SalesSlice[] {
  const paid = sales.filter((s) => s.amountSantim > 0);
  const named = paid.filter((s) => s.category !== null).sort((a, b) => b.amountSantim - a.amountSantim);
  const top = named.slice(0, 3);
  const all = paid.reduce((n, s) => n + s.amountSantim, 0);
  const other = all - top.reduce((n, s) => n + s.amountSantim, 0);
  const slices = other > 0 ? [...top, { category: null, amountSantim: other }] : top;
  const percents = shares(slices.map((s) => s.amountSantim));
  return slices.map((s, i) => ({ ...s, percent: percents[i] }));
}

/** Round axis steps from 0 to at least `max`. `whole` keeps the steps whole numbers. */
export function axisTicks(max: number, whole: boolean): number[] {
  const top = max > 0 ? max : 1;
  const raw = top / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step0 = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw - 1e-9) ?? 10 * power;
  const step = whole ? Math.max(1, Math.ceil(step0)) : step0;
  const ticks = [0];
  while (ticks[ticks.length - 1] < top - 1e-9) ticks.push(Number((ticks.length * step).toPrecision(12)));
  return ticks;
}

/** 250000 becomes "250K", for the axis. */
export function compactNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

/**
 * A smooth line through the points that never rises above or falls below its
 * neighbours (monotone cubic), so the curve cannot show a value that was not
 * there. Points are in SVG units.
 */
export function smoothPath(points: readonly (readonly [number, number])[]): string {
  if (points.length === 0) return "";
  const f = (n: number) => Number(n.toFixed(3));
  const start = `M${f(points[0][0])} ${f(points[0][1])}`;
  const n = points.length;
  if (n === 1) return start;
  const slope = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (
    start +
    points
      .slice(1)
      .map(([x, y], i) => {
        const [px, py] = points[i];
        const third = (x - px) / 3;
        return `C${f(px + third)} ${f(py + tangent[i] * third)} ${f(x - third)} ${f(y - tangent[i + 1] * third)} ${f(x)} ${f(y)}`;
      })
      .join("")
  );
}

/**
 * The runs of neighbouring values, as points in a 100 by 100 box. null is a
 * gap: the line stops and starts again, so it never invents a value.
 */
export function lineRuns(values: readonly (number | null)[], max: number): [number, number][][] {
  const runs: [number, number][][] = [];
  let open = false;
  values.forEach((v, i) => {
    if (v === null) {
      open = false;
      return;
    }
    if (!open) runs.push([]);
    open = true;
    runs[runs.length - 1].push([(i / Math.max(1, values.length - 1)) * 100, 100 - (max > 0 ? v / max : 0) * 100]);
  });
  return runs;
}

/* ------------------------------------------------------------------------- */
/* Mapping the admin_dashboard JSON                                          */
/* ------------------------------------------------------------------------- */

export const METRICS = ["revenue", "customers", "workers", "purchases"] as const;
export type Metric = (typeof METRICS)[number];

export type Figure = { total: number; current: number; previous: number };

export type SeriesPoint = { date: string } & Partial<Record<Metric, number>>;

export type AdminDashboard = {
  /** A section is null when the role may not see it. Never shown as zero. */
  workers: (Figure & { verified: number; pending: number; suspended: number }) | null;
  customers: Figure | null;
  purchases: Figure | null;
  /** In santim. */
  revenue: Figure | null;
  recentWorkers:
    | {
        id: string;
        displayName: string;
        profession: string;
        photoKey: string | null;
        isListed: boolean;
        verificationStatus: VerificationStatus;
      }[]
    | null;
  sales: { category: string | null; amountSantim: number }[] | null;
  transactions:
    | {
        id: string;
        amountSantim: number;
        status: string;
        needsReview: boolean;
        createdAt: string;
        /** null when deleted. */
        workerName: string | null;
        customerName: string | null;
      }[]
    | null;
  needsReview: number;
  series: SeriesPoint[];
};

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter((x): x is Json => obj(x) !== null) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const textOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
/** Counts and santim are whole and never negative; anything else is a fault. */
const count = (v: unknown): number => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
};

function figure(v: unknown): Figure | null {
  const o = obj(v);
  return o && { total: count(o.total), current: count(o.current), previous: count(o.previous) };
}

/** null when the JSON is not a dashboard, so the page shows an error, not zeros. */
export function dashboardFromJson(json: unknown): AdminDashboard | null {
  const o = obj(json);
  if (!o || !Array.isArray(o.series)) return null;
  const workers = figure(o.workers);
  const w = obj(o.workers);
  return {
    workers: workers && w && { ...workers, verified: count(w.verified), pending: count(w.pending), suspended: count(w.suspended) },
    customers: figure(o.customers),
    purchases: figure(o.purchases),
    revenue: figure(o.revenue),
    recentWorkers: !Array.isArray(o.recent_workers)
      ? null
      : list(o.recent_workers).map((r) => ({
          id: str(r.id),
          displayName: str(r.display_name),
          profession: str(r.profession),
          photoKey: textOrNull(r.photo_key),
          isListed: r.is_listed === true,
          verificationStatus: VERIFICATION_STATUSES.find((s) => s === r.verification_status) ?? "pending",
        })),
    sales: !Array.isArray(o.sales)
      ? null
      : list(o.sales).map((s) => ({ category: textOrNull(s.category), amountSantim: count(s.amount) })),
    transactions: !Array.isArray(o.transactions)
      ? null
      : list(o.transactions).map((t) => ({
          id: str(t.id),
          amountSantim: count(t.amount_santim),
          status: str(t.status),
          needsReview: t.issue != null && t.status !== "refunded",
          createdAt: str(t.created_at),
          workerName: textOrNull(t.worker_name),
          customerName: textOrNull(t.customer_name),
        })),
    needsReview: count(o.needs_review),
    series: list(o.series).map((p) => {
      const point: SeriesPoint = { date: str(p.date) };
      for (const m of METRICS) if (m in p) point[m] = count(p[m]);
      return point;
    }),
  };
}

/** "17 Dec 2026, 14:05", Ethiopian time. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
}
