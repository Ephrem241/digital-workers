import { test } from "node:test";
import assert from "node:assert/strict";
import type { Period } from "./admin-dashboard.ts";
import { activityFromRow, describeActivity } from "./admin-activity.ts";
import {
  averageValuePair,
  changeOf,
  conversionPair,
  exportParams,
  filterOptionsFromJson,
  NO_REPORT_FILTERS,
  paymentLinesFromRows,
  rate,
  readReportFilters,
  reportExportFromRow,
  reportFromJson,
  reportHref,
  signedPercent,
  stepChanges,
  workerLinesFromRows,
} from "./admin-reports.ts";
import { buildReportFile, categoryTable, formatCell, previousPeriod, reportFigures, revenueTable, workerTable } from "./admin-report-tables.ts";

const period: Period = { range: "30d", from: "2026-11-26", to: "2026-12-25", view: "day" };
const pair = (current: number, previous = 0) => ({ current, previous });
const figuresJson = {
  revenue: pair(25000, 20000),
  purchases: pair(4, 5),
  purchase_value: pair(18000, 20000),
  customers: pair(2, 1),
  workers: pair(2, 1),
  conversion: { purchases: 3, views: 24, previous_purchases: 0, previous_views: 0 },
  views_since: "2026-12-01",
};
const point = (date: string, revenue: number, purchases = 1) => ({
  date, revenue, purchases, purchase_value: revenue, transactions: 2, successful: 1, failed: 1, cancelled: 0, customers: 1, workers: 0,
});
const workerRow = {
  worker_id: "w1", display_name: "Selam", profession: "Nanny", photo_key: null, category_name: "Nannies", location: "Bole",
  views: 10, favourites: 1, purchases: 2, counted_purchases: 1, revenue_santim: 10000,
};

test("filters: only known values, and only where they apply", () => {
  assert.deepEqual(readReportFilters({}), { report: "overview", ...NO_REPORT_FILTERS, sort: "revenue", page: 1 });
  assert.deepEqual(
    readReportFilters({ report: "payments", category: "nannies", location: "bole", provider: "zz_a", status: "failed", sort: "views", page: "3" }),
    { report: "payments", category: "nannies", location: "bole", provider: "zz_a", status: "failed", sort: "revenue", page: 3 },
  );
  const bad = readReportFilters({ report: "secrets", category: "+251 911", location: "<b>", provider: "A B", status: "paid", page: "-4" });
  assert.deepEqual(bad, { report: "overview", ...NO_REPORT_FILTERS, sort: "revenue", page: 1 });
  assert.equal(readReportFilters({ report: "revenue", status: "failed" }).status, null);
});

test("links keep the period and filters, and start at page 1", () => {
  const f = readReportFilters({ report: "payments", category: "nannies", status: "failed", page: "3" });
  assert.equal(reportHref("/r", period, f, { page: 4 }), "/r?report=payments&category=nannies&status=failed&page=4");
  assert.equal(reportHref("/r", period, f, { report: "workers" }), "/r?report=workers&category=nannies");
  assert.equal(reportHref("/r", { ...period, range: "7d" }, f, { report: "overview", ...NO_REPORT_FILTERS }), "/r?range=7d");
});

test("an export sends exact dates and never a page", () => {
  const params = exportParams(period, readReportFilters({ report: "workers", sort: "views", page: "3" }));
  assert.deepEqual(params, { range: "custom", from: "2026-11-26", to: "2026-12-25", view: "day", report: "workers", sort: "views" });
});

test("rates never divide by zero", () => {
  assert.equal(rate(0, 0), null);
  assert.equal(rate(1, 4), 25);
  assert.equal(changeOf({ current: 5, previous: 0 }), null);
  assert.equal(changeOf({ current: null, previous: 5 }), null);
  assert.deepEqual(stepChanges([0, 10, 5, 5]), [null, null, -50, 0]);
  assert.deepEqual([20, -5, 0, null].map(signedPercent), ["+20%", "-5%", "0%", "–"]);
});

test("overview: average value and conversion come from their own figures", () => {
  const r = reportFromJson("revenue", { figures: figuresJson, series: [point("2026-12-01", 25000)] });
  assert.ok(r);
  // 18,000 over 4 purchases, not 25,000: a double payment is revenue but not a purchase.
  assert.deepEqual(averageValuePair(r.figures), { current: 4500, previous: 4000 });
  assert.deepEqual(conversionPair(r.figures), { current: 12.5, previous: null });
  const provider = reportFromJson("revenue", { figures: { ...figuresJson, conversion: null }, series: [] });
  assert.deepEqual(provider && conversionPair(provider.figures), { current: null, previous: null });
});

test("a wrong or missing figure is an error, never a zero", () => {
  const good = { figures: figuresJson, series: [point("2026-12-01", 1)] };
  assert.ok(reportFromJson("revenue", good));
  assert.equal(reportFromJson("revenue", null), null);
  assert.equal(reportFromJson("revenue", { figures: figuresJson }), null);
  assert.equal(reportFromJson("customers", good), null);
  for (const revenue of [-1, 1.5, "x", null, undefined]) {
    assert.equal(reportFromJson("revenue", { ...good, figures: { ...figuresJson, revenue: { current: revenue, previous: 0 } } }), null);
  }
  assert.equal(workerLinesFromRows([{ ...workerRow, views: null }]), null);
  assert.equal(paymentLinesFromRows([{ payment_id: "p", created_at: "x", reference: "r", provider_name: "A", amount_santim: 1, status: "odd" }]), null);
  assert.equal(filterOptionsFromJson({ categories: [] }), null);
});

test("customers: frequency has five steps, retention needs earlier buyers", () => {
  const customers = { active: pair(3, 1), buyers: pair(2, 0), returning: pair(1), retained: 0, purchases: 3, frequency: [1, 1, 0, 0, 0] };
  const r = reportFromJson("customers", { figures: figuresJson, series: [], customers });
  assert.ok(r);
  const figures = reportFigures(r);
  assert.equal(figures[3].current, 1.5);
  assert.equal(figures[4].current, null);
  assert.equal(reportFromJson("customers", { figures: figuresJson, series: [], customers: { ...customers, frequency: [1] } }), null);
});

test("tables: categories add up to 100% and a deleted worker is Other", () => {
  const line = { views: 0, counted_purchases: 0, purchases: 1, previous_revenue: 0, active: true };
  const r = reportFromJson("categories", {
    figures: figuresJson,
    categories: [
      { ...line, slug: "a", name: "A", revenue: 1000, views: 4, counted_purchases: 1, previous_revenue: 500 },
      { ...line, slug: "b", name: "B", revenue: 1000, active: false },
      { ...line, slug: null, name: null, revenue: 1000 },
    ],
  });
  assert.ok(r?.report === "categories");
  const t = categoryTable(r.categories);
  assert.deepEqual(t.rows[0], ["A", 1000, 33.4, 100, 1, 4, 25]);
  assert.equal(t.rows[1][0], "B (Hidden)");
  assert.equal(t.rows[2][0], "Other");
  assert.equal(t.rows.reduce((n, row) => n + Math.round(Number(row[2]) * 10), 0), 1000);
});

test("tables: the change of a step, and a deleted worker's row", () => {
  const r = reportFromJson("revenue", { figures: figuresJson, series: [point("2026-12-01", 1000, 0), point("2026-12-02", 1500, 3)] });
  assert.ok(r?.report === "revenue");
  assert.deepEqual(revenueTable(r.series, "day").rows, [["2026-12-01", 1000, null, 0, null], ["2026-12-02", 1500, 50, 3, 500]]);
  const [deleted] = workerLinesFromRows([{ ...workerRow, worker_id: null, display_name: null }]) ?? [];
  assert.equal(workerTable([deleted]).rows[0][0], "Deleted worker");
});

test("cells as people read them", () => {
  assert.equal(formatCell("etb", 124500, "day"), "ETB 1,245");
  assert.equal(formatCell("percent", 12.34, "day"), "12.3%");
  assert.equal(formatCell("step", "2026-12-01", "month"), "December 2026");
  assert.equal(formatCell("datetime", "2026-12-24T21:30:00Z", "day"), "25 Dec 2026, 00:30");
  assert.equal(formatCell("count", null, "day"), "–");
});

test("a file says which period, filters and comparison it covers", () => {
  assert.deepEqual(previousPeriod(period), { from: "2026-10-27", to: "2026-11-25" });
  const report = reportFromJson("revenue", { figures: figuresJson, series: [] });
  assert.ok(report);
  const file = buildReportFile({
    report,
    rows: {},
    period,
    filters: readReportFilters({ report: "revenue", category: "nannies", provider: "gone" }),
    options: { categories: [{ value: "nannies", label: "Nannies" }], locations: [], providers: [] },
    now: new Date("2026-12-25T09:00:00Z"),
  });
  assert.equal(file.title, "Revenue Report");
  assert.equal(file.createdAt, "25 Dec 2026, 12:00");
  assert.deepEqual(file.filters, [{ label: "Category", value: "Nannies" }, { label: "Payment provider", value: "gone" }]);
  assert.equal(file.figures[0].change, 25);
});

test("an earlier export can be repeated from the log", () => {
  const details = { report: "payments", format: "pdf", rows: 4, from: "2026-12-01", to: "2026-12-25", view: "week", category: "nannies", payment_status: "failed" };
  const x = reportExportFromRow({ id: 7, exported_at: "2026-12-25T09:00:00Z", actor_name: "Finance F", details });
  assert.ok(x);
  assert.deepEqual(exportParams(x.period, x.filters), {
    range: "custom", from: "2026-12-01", to: "2026-12-25", view: "week", report: "payments", category: "nannies", status: "failed",
  });
  assert.equal(reportExportFromRow({ id: 7, exported_at: "x", details: { ...details, format: "exe" } }), null);
  assert.equal(reportExportFromRow({ id: 7, exported_at: "x", details: null }), null);
});

test("the audit log names the report and its format", () => {
  const e = activityFromRow({
    id: 1, occurred_at: "2026-12-25T09:00:00Z", area: "finance", kind: "report_exported", actor_id: "a", actor_name: "F", actor_role: "finance_admin",
    worker_id: null, worker_name: null, worker_profession: null, worker_photo_key: null, profile_id: null, profile_name: null,
    payment_id: null, amount_santim: null, details: { report: "revenue", format: "xlsx" }, total_count: 1,
  });
  assert.ok(e);
  assert.deepEqual(describeActivity(e, { permissions: ["finance"] }), {
    title: "Report exported", subject: "Revenue Report, Excel", href: "/admin/reports/history",
  });
});
