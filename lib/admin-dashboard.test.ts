import { test } from "node:test";
import assert from "node:assert/strict";
import { accessFromRow, can } from "./admin-access.ts";
import { activityActor, activityFromRow, auditHref, describeActivity, readAuditFilters, visibleAreas, type ActivityRow } from "./admin-activity.ts";
import {
  axisLabel,
  axisTicks,
  compactNumber,
  dashboardFromJson,
  daysInPeriod,
  defaultView,
  ethiopianToday,
  labelIndexes,
  lineRuns,
  parseDay,
  percentChange,
  periodLabel,
  pointLabel,
  rangeHref,
  readPeriod,
  relativeTime,
  salesSlices,
  shares,
  smoothPath,
  viewAllowed,
  viewHref,
} from "./admin-dashboard.ts";

const TODAY = "2026-12-17";

test("access: only known admin roles, only known permissions", () => {
  const row = { role: "finance_admin", full_name: "F", permissions: ["finance", "everything"] };
  const access = accessFromRow(row);
  assert.deepEqual(access, { role: "finance_admin", fullName: "F", permissions: ["finance"], blocked: null });
  assert.equal(can(access!, "finance"), true);
  assert.equal(can(access!, "workers"), false);
  assert.equal(accessFromRow({ ...row, role: "customer" }), null);
  assert.equal(accessFromRow(undefined), null);
  assert.deepEqual(accessFromRow({ role: "admin", full_name: null, permissions: null })?.permissions, []);
});

test("today is the Ethiopian day", () => {
  assert.equal(ethiopianToday(new Date("2026-12-16T20:59:00Z")), "2026-12-16");
  assert.equal(ethiopianToday(new Date("2026-12-16T21:00:00Z")), "2026-12-17");
});

test("parseDay accepts only real days", () => {
  assert.equal(parseDay("2026-02-28"), "2026-02-28");
  for (const bad of ["2026-02-30", "2026-13-01", "17-12-2026", "2026-1-1", "", null, undefined, 5]) {
    assert.equal(parseDay(bad), null, String(bad));
  }
});

test("presets include today and have the length they say", () => {
  const p = (range: string) => readPeriod({ range }, TODAY);
  assert.deepEqual(p("7d"), { range: "7d", from: "2026-12-11", to: TODAY, view: "day" });
  assert.equal(daysInPeriod(p("30d").from, TODAY), 30);
  assert.equal(daysInPeriod(p("90d").from, TODAY), 90);
  assert.equal(p("90d").view, "week");
  assert.deepEqual(p("12m"), { range: "12m", from: "2025-12-18", to: TODAY, view: "month" });
  assert.deepEqual(p("year"), { range: "year", from: "2026-01-01", to: TODAY, view: "month" });
  assert.equal(readPeriod({ range: "12m" }, "2028-02-29").from, "2027-03-02");
});

test("no or unknown range is the last 30 days", () => {
  for (const raw of [{}, { range: "nope" }, { range: "custom" }, { range: "custom", from: "2026-01-01" }, { range: "custom", from: "x", to: "y" }]) {
    const p = readPeriod(raw, TODAY);
    assert.equal(p.range, "30d");
    assert.equal(p.from, "2026-11-18");
  }
});

test("custom ranges are ordered and never in the future", () => {
  const custom = (from: string, to: string) => readPeriod({ range: "custom", from, to }, TODAY);
  assert.deepEqual(custom("2026-03-10", "2026-03-01"), { range: "custom", from: "2026-03-01", to: "2026-03-10", view: "day" });
  assert.equal(custom("2026-12-01", "2030-01-01").to, TODAY);
  assert.deepEqual([custom("2027-01-01", "2027-02-01").from, custom("2027-01-01", "2027-02-01").to], [TODAY, TODAY]);
  assert.equal(custom("1990-01-01", "2026-01-01").from, "2000-01-01");
  assert.deepEqual([custom("1990-01-01", "1991-01-01").from, custom("1990-01-01", "1991-01-01").to], ["2000-01-01", "2000-01-01"]);
});

test("the step is respected unless it draws too many points", () => {
  assert.equal(readPeriod({ range: "12m", view: "day" }, TODAY).view, "day");
  assert.equal(readPeriod({ range: "12m", view: "hour" }, TODAY).view, "month");
  const long = { range: "custom", from: "2020-01-01", to: "2026-01-01" };
  assert.equal(readPeriod({ ...long, view: "day" }, TODAY).view, "year");
  assert.equal(readPeriod({ ...long, view: "week" }, TODAY).view, "week");
  assert.equal(viewAllowed("day", { from: "2020-01-01", to: "2026-01-01" }), false);
  assert.deepEqual([defaultView(31), defaultView(32), defaultView(183), defaultView(1831)], ["day", "week", "month", "year"]);
});

test("links keep the range", () => {
  assert.equal(rangeHref("/admin", "30d"), "/admin");
  assert.equal(rangeHref("/admin", "7d"), "/admin?range=7d");
  assert.equal(viewHref("/admin", readPeriod({ range: "7d" }, TODAY), "week"), "/admin?range=7d&view=week");
  const custom = readPeriod({ range: "custom", from: "2026-01-01", to: "2026-01-31" }, TODAY);
  assert.equal(viewHref("/admin", custom, "week"), "/admin?range=custom&from=2026-01-01&to=2026-01-31&view=week");
});

test("labels", () => {
  assert.equal(axisLabel("2026-11-10", "day"), "10 Nov");
  assert.equal(axisLabel("2026-11-01", "month"), "Nov 2026");
  assert.equal(axisLabel("2026-01-01", "year"), "2026");
  assert.equal(pointLabel("2026-11-02", "week"), "Week from 2 November 2026");
  assert.equal(periodLabel({ from: "2026-11-02", to: "2026-11-02" }), "2 November 2026");
  assert.deepEqual(labelIndexes(30, 5), [0, 8, 16, 24]);
  assert.deepEqual(labelIndexes(3, 5), [0, 1, 2]);
  assert.deepEqual(labelIndexes(1, 5), [0]);
  assert.deepEqual(labelIndexes(0, 5), []);
});

test("relative time", () => {
  const now = new Date("2026-12-17T12:00:00Z");
  assert.equal(relativeTime("2026-12-17T11:59:40Z", now), "just now");
  assert.equal(relativeTime("2026-12-17T12:00:30Z", now), "just now");
  assert.equal(relativeTime("2026-12-17T11:58:00Z", now), "2m ago");
  assert.equal(relativeTime("2026-12-17T09:00:00Z", now), "3h ago");
  assert.equal(relativeTime("2026-12-15T11:00:00Z", now), "2d ago");
  assert.equal(relativeTime("2026-12-01T11:00:00Z", now), "1 Dec 2026");
  assert.equal(relativeTime("nope", now), "");
});

test("percentage change has no answer from zero", () => {
  assert.equal(percentChange(112, 100), 12);
  assert.equal(percentChange(50, 100), -50);
  assert.equal(percentChange(0, 100), -100);
  assert.equal(percentChange(5, 0), null);
  assert.equal(percentChange(0, 0), null);
});

test("shares always add up to 100", () => {
  assert.deepEqual(shares([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(shares([42000, 34000, 14000, 10000]), [42, 34, 14, 10]);
  assert.deepEqual(shares([0, 0]), [0, 0]);
});

test("sales: top three, the rest and deleted workers are Other", () => {
  const s = (category: string | null, amountSantim: number) => ({ category, amountSantim });
  assert.deepEqual(
    salesSlices([s("A", 100), s(null, 900), s("B", 400), s("C", 300), s("D", 200)]).map((x) => [x.category, x.amountSantim]),
    [["B", 400], ["C", 300], ["D", 200], [null, 1000]],
  );
  assert.deepEqual(salesSlices([s("A", 500)]), [{ category: "A", amountSantim: 500, percent: 100 }]);
  assert.deepEqual(salesSlices([]), []);
});

test("axis steps are round and reach the highest value", () => {
  assert.deepEqual(axisTicks(980_000, false), [0, 250_000, 500_000, 750_000, 1_000_000]);
  assert.deepEqual(axisTicks(3, true), [0, 1, 2, 3]);
  assert.deepEqual(axisTicks(0, true), [0, 1]);
  assert.deepEqual(axisTicks(9, true), [0, 3, 6, 9]);
  for (const max of [1, 7, 13, 99, 101, 12_345]) assert.ok(axisTicks(max, true).at(-1)! >= max);
  assert.equal(compactNumber(250_000), "250K");
});

test("the curve stays between its points", () => {
  assert.equal(smoothPath([]), "");
  assert.equal(smoothPath([[0, 5]]), "M0 5");
  const path = smoothPath([[0, 100], [10, 100], [20, 0], [30, 0]]);
  const ys = [...path.matchAll(/[\d.-]+ ([\d.-]+)/g)].map((m) => Number(m[1]));
  assert.ok(ys.every((y) => y >= 0 && y <= 100), path);
});

test("dashboard: a missing section is null, not zero", () => {
  const d = dashboardFromJson({
    purchases: { total: 2, current: "1", previous: 0 },
    revenue: { total: 4_500_000_000, current: 100, previous: 50 },
    sales: [{ category: null, amount: 100 }],
    transactions: [{ id: "p", amount_santim: 5000, status: "failed", issue: "amount_mismatch", created_at: "x", worker_name: null, customer_name: "C" }],
    needs_review: 1,
    series: [{ date: "2026-12-01", purchases: 1, revenue: 100 }],
  });
  assert.equal(d?.workers, null);
  assert.equal(d?.customers, null);
  assert.equal(d?.recentWorkers, null);
  assert.deepEqual(d?.purchases, { total: 2, current: 1, previous: 0 });
  assert.equal(d?.revenue?.total, 4_500_000_000);
  assert.equal(d?.transactions?.[0].needsReview, true);
  assert.deepEqual(d?.series, [{ date: "2026-12-01", purchases: 1, revenue: 100 }]);
  assert.equal("workers" in d!.series[0], false);
  for (const bad of [null, undefined, [], "x", {}]) assert.equal(dashboardFromJson(bad), null);
});

const row: ActivityRow = {
  id: "7", occurred_at: "2026-12-17T10:00:00Z", area: "worker", kind: "worker_price_changed",
  actor_id: "user_a", actor_name: "Sara", actor_role: "admin",
  worker_id: "w1", worker_name: "Selam A.", worker_profession: "Chef", worker_photo_key: null,
  profile_id: null, profile_name: null, payment_id: null, amount_santim: null,
  details: { changed: ["price"], old_price_santim: 5000, price_santim: 6000 }, total_count: 1,
};

test("activity rows", () => {
  const e = activityFromRow(row)!;
  assert.equal(e.id, 7);
  assert.deepEqual(e.actor, { name: "Sara", role: "admin" });
  assert.deepEqual([e.oldPriceSantim, e.priceSantim, e.changed], [5000, 6000, ["price"]]);
  const system = activityFromRow({ ...row, actor_id: null, actor_name: null, worker_id: null, worker_name: null, details: null })!;
  assert.equal(system.actor, null);
  assert.equal(system.worker, null);
  assert.deepEqual(system.changed, []);
  assert.equal(activityFromRow({ ...row, area: "future" }), null);
});

test("audit filters and areas per role", () => {
  assert.deepEqual(visibleAreas({ permissions: ["finance"] }), ["purchase", "finance"]);
  assert.deepEqual(visibleAreas({ permissions: ["workers", "customers"] }), ["worker", "category", "customer", "purchase"]);
  assert.equal(visibleAreas({ permissions: ["workers", "customers", "finance", "roles"] }).length, 6);
  assert.deepEqual(readAuditFilters({ area: "worker", from: "2026-02-01", to: "2026-01-01" }), { area: "worker", from: "2026-01-01", to: "2026-02-01" });
  assert.deepEqual(readAuditFilters({ area: "x", from: "x" }), { area: null, from: null, to: null });
  assert.equal(auditHref("/a", { area: "role", from: null, to: "2026-01-01" }, 2), "/a?area=role&to=2026-01-01&page=2");
  assert.equal(auditHref("/a", { area: null, from: null, to: null }), "/a");
});

test("activity in words, linked only where the role may go", () => {
  const all = { permissions: ["workers", "customers", "finance", "roles"] } as const;
  const finance = { permissions: ["finance"] } as const;
  const support = { permissions: ["workers", "customers"] } as const;
  const e = (over: Partial<ActivityRow>) => activityFromRow({ ...row, ...over })!;
  assert.deepEqual(describeActivity(e({}), all), {
    title: "Unlock price changed", subject: "Selam A. – ETB 50 to ETB 60", href: "/admin/workers/w1",
  });
  assert.equal(describeActivity(e({}), finance).href, null);
  const gone = describeActivity(e({ kind: "worker_deleted", worker_id: null, worker_name: null, details: {} }), all);
  assert.deepEqual([gone.subject, gone.href], ["Deleted worker", null]);

  const bought = { area: "purchase", kind: "contact_purchased", payment_id: "p1", profile_id: "user_c", profile_name: "", amount_santim: 5000, details: {} };
  assert.deepEqual(describeActivity(e(bought), finance), { title: "New purchase", subject: "ETB 50 – Selam A.", href: "/admin/payments/p1" });
  const noMoney = describeActivity(e({ ...bought, payment_id: null, amount_santim: null }), support);
  assert.deepEqual([noMoney.subject, noMoney.href], ["Selam A.", "/admin/customers/user_c"]);

  const role = e({ area: "role", kind: "role_changed", worker_id: null, profile_id: "u", profile_name: "Sara", details: { old_role: null, role: "finance_admin" } });
  assert.equal(describeActivity(role, all).subject, "Sara – Customer to Finance Admin");
  const refund = e({ ...bought, area: "finance", kind: "refund_recorded", details: { revoked_access: true } });
  assert.equal(describeActivity(refund, finance).subject, "ETB 50 – Selam A. – access removed");
  assert.equal(describeActivity(e({ area: "customer", kind: "customer_deleted", profile_id: "u", profile_name: "" }), all).href, null);
  assert.equal(describeActivity(e({ kind: "brand_new_kind", details: {} }), all).title, "brand_new_kind");

  assert.deepEqual(activityActor(e({})), { name: "Sara", role: "Admin" });
  assert.equal(activityActor(e({ actor_id: null })).name, "System");
  assert.equal(activityActor(e({ actor_id: null, details: { backfilled: true } })).name, "Not recorded");
});

test("links keep the page's other parameters", () => {
  assert.equal(rangeHref("/p", "30d", { q: "a" }), "/p?q=a");
  assert.equal(rangeHref("/p", "7d", { q: "a" }), "/p?range=7d&q=a");
  const period = { range: "7d", from: "2026-12-11", to: "2026-12-17", view: "day" } as const;
  assert.equal(viewHref("/p", period, "week", { status: "failed" }), "/p?range=7d&view=week&status=failed");
});

test("line runs break at a gap", () => {
  assert.deepEqual(lineRuns([0, 50, null, 100, null], 100), [[[0, 100], [25, 50]], [[75, 0]]]);
  assert.deepEqual(lineRuns([null, null], 100), []);
  assert.deepEqual(lineRuns([5], 0), [[[0, 100]]]);
});

test("finance events without a worker never read as a deleted worker", () => {
  const base = {
    id: 1, occurred_at: "2026-12-17T00:00:00Z", area: "finance", actor_id: null, actor_name: null, actor_role: null,
    worker_id: null, worker_name: null, worker_profession: null, worker_photo_key: null, profile_id: null, profile_name: null,
    payment_id: null, amount_santim: null, total_count: 1,
  };
  const finance = { permissions: ["finance"] as ("finance")[] };
  const exported = activityFromRow({ ...base, kind: "payments_exported", details: { rows: 1200 } });
  const changed = activityFromRow({ ...base, kind: "payment_provider_changed", details: { provider: "somepay", enabled: false, mode: "test" } });
  assert.ok(exported && changed);
  assert.equal(describeActivity(exported, finance).subject, "1,200 transactions");
  assert.equal(describeActivity(changed, finance).subject, "somepay – switched off – test mode");
});

test("activity: settings and system events link only for someone who may open Settings", () => {
  const base: ActivityRow = {
    id: 9, occurred_at: "2026-12-25T09:00:00Z", area: "settings", kind: "price_rules_changed", actor_id: "u", actor_name: "A",
    actor_role: "super_admin", worker_id: null, worker_name: null, worker_profession: null, worker_photo_key: null,
    profile_id: null, profile_name: null, payment_id: null, amount_santim: null,
    details: { default: 5000, min: 2000, max: 50_000 }, total_count: 1,
  };
  const may = { permissions: ["settings"] } as const;
  const rules = activityFromRow(base)!;
  assert.deepEqual(rules.priceRules, { defaultSantim: 5000, minSantim: 2000, maxSantim: 50_000 });
  assert.match(describeActivity(rules, may).subject, /ETB/);
  assert.ok(describeActivity(rules, may).href?.startsWith("/admin/settings/"));
  assert.equal(describeActivity(rules, { permissions: [] }).href, null);
  const job = activityFromRow({ ...base, area: "system", kind: "job_failed", details: { job: "r2_delete_public" } })!;
  assert.equal(describeActivity(job, may).subject, "Delete a public image");
  assert.equal(describeActivity(job, may).href, "/admin/settings/system");
});
