import { test } from "node:test";
import assert from "node:assert/strict";
import type { Period } from "./admin-dashboard.ts";
import {
  canCheck,
  canRefund,
  EXPORT_COLUMNS,
  exportCells,
  failureRate,
  formatDateTime,
  formatPercent,
  hasPaymentFilters,
  ISSUE_NOTE_MAX,
  paymentAnalyticsFromJson,
  paymentHistoryFromJson,
  paymentsHref,
  providerShares,
  readIssueNote,
  readPaymentFilters,
  successRate,
  paymentCustomerName,
  paymentDetailFromRow,
  paymentListItemFromRow,
  paymentStatusFromParam,
  readRefundForm,
  REFUND_REASON_MAX,
  REFUND_REFERENCE_MAX,
  type AdminPaymentDetailRow,
  type AdminPaymentListRow,
} from "./admin-payments.ts";

function form(values: Record<string, string>) {
  return { get: (name: string) => values[name] ?? null };
}

const listRow: AdminPaymentListRow = {
  payment_id: "p1",
  created_at: "2026-12-01T00:00:00Z",
  amount_santim: 15000,
  currency: "ETB",
  status: "succeeded",
  mode: "live",
  provider: "test",
  provider_name: "Test Provider",
  provider_reference: "REF-1",
  provider_transaction_id: "TX-1",
  customer_id: "c1",
  customer_name: " Hana ",
  customer_email: "hana@example.com",
  worker_id: "w1",
  worker_name: "Worker One",
  worker_photo_key: null,
  access: "unlocked",
  issue: null,
  total_count: "3",
};

const detailRow: AdminPaymentDetailRow = {
  ...listRow,
  updated_at: "2026-12-02T00:00:00Z",
  succeeded_at: "2026-12-01T00:00:00Z",
  refunded_at: null,
  received_santim: 15000,
  provider_enabled: true,
  worker_profession: "Driver",
  issue_resolved_at: null,
  issue_note: null,
  issue_resolved_by_name: null,
  purchase_id: "buy1",
  purchase_created_at: "2026-12-01T00:00:01Z",
  purchase_revoked_at: null,
  refund_amount_santim: null,
  refund_reason: null,
  refund_reference: null,
  refund_revoked_access: null,
  refund_recorded_by_name: null,
  refund_created_at: null,
};

test("status filter accepts only payment statuses", () => {
  assert.equal(paymentStatusFromParam("refunded"), "refunded");
  assert.equal(paymentStatusFromParam(["pending", "failed"]), "pending");
  assert.equal(paymentStatusFromParam("paid"), null);
  assert.equal(paymentStatusFromParam(undefined), null);
});

test("only paid payments can be refunded", () => {
  assert.equal(canRefund("succeeded"), true);
  for (const s of ["pending", "failed", "cancelled", "refunded"] as const) assert.equal(canRefund(s), false);
});

test("list rows map customer, worker and access", () => {
  const item = paymentListItemFromRow(listRow);
  assert.ok(item);
  assert.deepEqual(item.customer, { id: "c1", name: "Hana", email: "hana@example.com" });
  assert.deepEqual(item.worker, { id: "w1", name: "Worker One", photoKey: null });
  assert.equal(item.access, "unlocked");
});

test("list rows: deleted people, unknown access, bad rows", () => {
  const item = paymentListItemFromRow({ ...listRow, customer_id: null, worker_id: null, access: "weird" });
  assert.ok(item);
  assert.equal(item.customer, null);
  assert.equal(item.worker, null);
  assert.equal(item.access, "none");
  assert.equal(paymentListItemFromRow({ ...listRow, status: "paid" }), null);
  assert.equal(paymentListItemFromRow({ ...listRow, amount_santim: 0 }), null);
  assert.equal(paymentListItemFromRow({ ...listRow, amount_santim: 1.5 }), null);
});

test("review: open issue and received amount, cleared by a refund or a note", () => {
  const review = { ...detailRow, issue: "amount_mismatch", received_santim: 100 };
  const open = paymentDetailFromRow({ ...review, status: "failed" });
  assert.equal(open?.issue, "amount_mismatch");
  assert.equal(open?.receivedSantim, 100);
  assert.equal(open?.resolution, null);
  assert.equal(paymentDetailFromRow({ ...review, status: "refunded" })?.issue, null);
  const settled = paymentDetailFromRow({
    ...review,
    status: "failed",
    issue_resolved_at: "2026-12-04T00:00:00Z",
    issue_note: "Money returned",
    issue_resolved_by_name: "Admin A",
  });
  assert.equal(settled?.issue, null);
  assert.deepEqual(settled?.resolution, {
    issue: "amount_mismatch",
    note: "Money returned",
    byName: "Admin A",
    at: "2026-12-04T00:00:00Z",
  });
  // The normal case: what was received is the price.
  assert.equal(paymentDetailFromRow(detailRow)?.receivedSantim, null);
  assert.equal(paymentListItemFromRow({ ...listRow, issue: "duplicate_payment" })?.issue, "duplicate_payment");
});

test("mode and provider name have safe fallbacks", () => {
  const item = paymentListItemFromRow({ ...listRow, mode: "odd", provider_name: null });
  assert.equal(item?.mode, "test");
  assert.equal(item?.providerName, "test");
});

test("only a pending payment of an enabled provider can be checked", () => {
  assert.equal(canCheck({ status: "pending", providerEnabled: true }), true);
  assert.equal(canCheck({ status: "pending", providerEnabled: false }), false);
  assert.equal(canCheck({ status: "failed", providerEnabled: true }), false);
});

test("detail without a refund", () => {
  const d = paymentDetailFromRow(detailRow);
  assert.ok(d);
  assert.equal(d.refund, null);
  assert.deepEqual(d.purchase, { id: "buy1", createdAt: "2026-12-01T00:00:01Z", revokedAt: null });
});

test("detail with a refund that removed access", () => {
  const d = paymentDetailFromRow({
    ...detailRow,
    status: "refunded",
    refunded_at: "2026-12-03T00:00:00Z",
    purchase_revoked_at: "2026-12-03T00:00:00Z",
    refund_amount_santim: 15000,
    refund_reason: "Worker unreachable",
    refund_reference: "BANK-9",
    refund_revoked_access: true,
    refund_recorded_by_name: "Admin A",
    refund_created_at: "2026-12-03T00:00:00Z",
  });
  assert.ok(d);
  assert.equal(d.status, "refunded");
  assert.deepEqual(d.refund, {
    amountSantim: 15000,
    reason: "Worker unreachable",
    reference: "BANK-9",
    revokedAccess: true,
    recordedByName: "Admin A",
    createdAt: "2026-12-03T00:00:00Z",
  });
  assert.equal(d.purchase?.revokedAt, "2026-12-03T00:00:00Z");
});

test("detail without a purchase", () => {
  const d = paymentDetailFromRow({ ...detailRow, status: "failed", purchase_created_at: null });
  assert.equal(d?.purchase, null);
  assert.equal(paymentDetailFromRow({ ...detailRow, status: "nope" }), null);
});

test("refund form: valid, access kept by default", () => {
  const r = readRefundForm(form({ reason: "  Worker   unreachable ", reference: " ", confirmReturned: "on" }));
  assert.deepEqual(r, { ok: true, value: { reason: "Worker unreachable", reference: null, revokeAccess: false } });
});

test("refund form: remove access only when ticked", () => {
  const r = readRefundForm(form({ reason: "x", reference: "BANK-9", confirmReturned: "on", revokeAccess: "on" }));
  assert.deepEqual(r, { ok: true, value: { reason: "x", reference: "BANK-9", revokeAccess: true } });
});

test("refund form: reason and confirmation required", () => {
  const r = readRefundForm(form({ reason: "   ", revokeAccess: "on" }));
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.deepEqual(r.errors, { reason: "required", confirm: "required" });
  assert.equal(r.values.revokeAccess, true);
});

test("refund form: length limits", () => {
  const r = readRefundForm(
    form({
      reason: "a".repeat(REFUND_REASON_MAX + 1),
      reference: "b".repeat(REFUND_REFERENCE_MAX + 1),
      confirmReturned: "on",
    }),
  );
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.deepEqual(r.errors, { reason: "tooLong", reference: "tooLong" });
  const okAtLimit = readRefundForm(
    form({ reason: "a".repeat(REFUND_REASON_MAX), reference: "b".repeat(REFUND_REFERENCE_MAX), confirmReturned: "on" }),
  );
  assert.equal(okAtLimit.ok, true);
});

test("customer name falls back to email, then labels", () => {
  assert.equal(paymentCustomerName({ id: "c", name: "Hana", email: "h@x" }, "U", "D"), "Hana");
  assert.equal(paymentCustomerName({ id: "c", name: "", email: "h@x" }, "U", "D"), "h@x");
  assert.equal(paymentCustomerName({ id: "c", name: "", email: "" }, "U", "D"), "U");
  assert.equal(paymentCustomerName(null, "U", "D"), "D");
});

const ID = "11111111-1111-4111-8111-111111111111";
const PERIOD: Period = { range: "30d", from: "2026-11-25", to: "2026-12-24", view: "day" };

test("filters: good values are kept, bad ones are dropped", () => {
  const f = readPaymentFilters({
    q: "  DW-1 ", status: "failed", provider: "some_pay", check: "stuck",
    since: "2026-12-05", until: "2026-12-01", sort: "amount_low", page: "3", payment: ID,
  });
  assert.deepEqual(f, {
    search: "DW-1", status: "failed", provider: "some_pay", check: "stuck",
    since: "2026-12-01", until: "2026-12-05", sort: "amount_low", page: 3, selected: ID,
  });
  const none = readPaymentFilters({
    status: "paid", provider: "a' or 1=1", check: "x", since: "2026-02-30", sort: "name", page: "-1", payment: "1",
  });
  assert.deepEqual(none, readPaymentFilters({}));
  assert.equal(hasPaymentFilters(none), false);
  assert.equal(hasPaymentFilters(f), true);
  assert.equal(hasPaymentFilters(readPaymentFilters({ sort: "oldest", page: "2" })), false);
});

test("links keep the period and reset what no longer fits", () => {
  const none = readPaymentFilters({});
  assert.equal(paymentsHref("/p", PERIOD, none), "/p");
  const f = readPaymentFilters({ q: "a&b", page: "3", payment: ID });
  assert.equal(paymentsHref("/p", PERIOD, f), `/p?q=a%26b&page=3&payment=${ID}`);
  // A new filter: first page, nothing chosen.
  assert.equal(paymentsHref("/p", PERIOD, f, { status: "failed" }), "/p?q=a%26b&status=failed");
  assert.equal(paymentsHref("/p", PERIOD, f, { page: 4 }), "/p?q=a%26b&page=4");
  // Choosing a payment stays on the page.
  assert.equal(paymentsHref("/p", PERIOD, { ...f, selected: null }, { selected: ID }), `/p?q=a%26b&page=3&payment=${ID}`);
  const custom: Period = { range: "custom", from: "2026-12-01", to: "2026-12-10", view: "week" };
  assert.equal(paymentsHref("/p", custom, none), "/p?range=custom&from=2026-12-01&to=2026-12-10&view=week");
});

test("success and failure rates leave out pending and never round a failure away", () => {
  const c = { successful: 1999, failed: 1, cancelled: 0 };
  assert.equal(formatPercent(successRate(c)), "99.9%");
  assert.equal(formatPercent(failureRate(c)), "0.1%");
  assert.equal(formatPercent(successRate({ successful: 3, failed: 1, cancelled: 0 })), "75%");
  assert.equal(formatPercent(successRate({ successful: 5, failed: 0, cancelled: 0 })), "100%");
  assert.equal(formatPercent(successRate({ successful: 0, failed: 2, cancelled: 1 })), "0%");
  assert.equal(successRate({ successful: 0, failed: 0, cancelled: 0 }), null);
  assert.equal(formatPercent(null), "–");
});

const analytics = {
  revenue: { total: "900", current: 500, previous: 0 },
  counts: { transactions: 4, previous_transactions: 2, successful: 2, refunded: 1, failed: 1, cancelled: 0, pending: 1 },
  attention: { needs_review: 1, stuck: 0, no_access: 0 },
  providers: [
    { code: "a", name: "A", enabled: true, mode: "live", successful: 2, revenue: 300 },
    { code: "b", name: "B", enabled: false, mode: "live", successful: 1, revenue: 200 },
  ],
  series: [{ date: "2026-12-01", revenue: 500, transactions: 4, successful: 2, failed: 1, cancelled: 0 }],
};

test("analytics map, and a broken figure is an error instead of a zero", () => {
  const a = paymentAnalyticsFromJson(analytics);
  assert.ok(a);
  assert.deepEqual(a.revenue, { total: 900, current: 500, previous: 0 });
  assert.equal(a.counts.previousTransactions, 2);
  assert.equal(a.series[0].successful, 2);
  assert.deepEqual(providerShares(a.providers).map((p) => p.percent), [66.7, 33.3]);
  assert.deepEqual(providerShares(a.providers.map((p) => ({ ...p, successful: 0 }))).map((p) => p.percent), [0, 0]);
  assert.equal(paymentAnalyticsFromJson({ ...analytics, revenue: { total: null, current: 0, previous: 0 } }), null);
  assert.equal(paymentAnalyticsFromJson({ ...analytics, attention: undefined }), null);
  assert.equal(paymentAnalyticsFromJson(null), null);
});

test("history maps changes and events", () => {
  const h = paymentHistoryFromJson({
    changes: [
      { id: 1, occurred_at: "2026-12-01T00:00:00Z", kind: "payment_confirmed", details: { old_status: "pending", status: "succeeded" }, actor_name: null, actor_role: null },
      { id: 2, occurred_at: "2026-12-02T00:00:00Z", kind: "refund_recorded", details: null, actor_name: "Admin A", actor_role: "finance_admin" },
    ],
    events: [{ id: 5, event_id: "e1", source: "webhook", event_type: null, outcome: null, error_code: null, deliveries: 2, received_at: "2026-12-01T00:00:00Z" }],
  });
  assert.ok(h);
  assert.equal(h.changes[0].actor, null);
  assert.equal(h.changes[0].status, "succeeded");
  assert.deepEqual(h.changes[1].actor, { name: "Admin A", role: "finance_admin" });
  assert.equal(h.events[0].deliveries, 2);
  assert.equal(paymentHistoryFromJson({ changes: [] }), null);
});

test("the settle note is required and limited", () => {
  assert.deepEqual(readIssueNote(form({ note: "  Money   returned " })), { ok: true, note: "Money returned" });
  assert.equal(readIssueNote(form({})).ok, false);
  const long = readIssueNote(form({ note: "x".repeat(ISSUE_NOTE_MAX + 1) }));
  assert.equal(!long.ok && long.error, "tooLong");
});

test("dates are Ethiopian time", () => {
  assert.equal(formatDateTime("2026-12-10T21:32:00Z"), "11 Dec 2026, 00:32");
  assert.equal(formatDateTime("nope"), "");
});

test("export cells: columns in order, birr, nothing private", () => {
  const cells = exportCells([
    { created_at: "2026-12-10T11:32:00Z", provider_reference: "DW-1", amount_santim: 5025, currency: "ETB", customer_email: "a@b.c", phone: "+251900000000" },
  ]);
  assert.deepEqual(cells, [["10 Dec 2026, 14:32", "DW-1", "", "", "", "50.25", "", "ETB", "", "", "", "", ""]]);
  assert.equal(cells?.[0].length, EXPORT_COLUMNS.length);
  assert.equal(exportCells(null), null);
});
