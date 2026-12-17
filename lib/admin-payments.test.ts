import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canRefund,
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
  status: "succeeded",
  provider: "test",
  provider_reference: "REF-1",
  customer_id: "c1",
  customer_name: " Hana ",
  customer_email: "hana@example.com",
  worker_id: "w1",
  worker_name: "Worker One",
  access: "unlocked",
  total_count: "3",
};

const detailRow: AdminPaymentDetailRow = {
  ...listRow,
  updated_at: "2026-12-02T00:00:00Z",
  succeeded_at: "2026-12-01T00:00:00Z",
  refunded_at: null,
  currency: "ETB",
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
  assert.deepEqual(item.worker, { id: "w1", name: "Worker One" });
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

test("review: issue and received amount, cleared by a refund", () => {
  const review = { id: "p1", issue: "amount_mismatch", received_santim: 100 };
  const open = paymentDetailFromRow({ ...detailRow, status: "failed" }, review);
  assert.equal(open?.issue, "amount_mismatch");
  assert.equal(open?.receivedSantim, 100);
  assert.equal(paymentDetailFromRow({ ...detailRow, status: "refunded" }, review)?.issue, null);
  // The normal case: what was received is the price.
  const normal = paymentDetailFromRow(detailRow, { id: "p1", issue: null, received_santim: detailRow.amount_santim });
  assert.equal(normal?.issue, null);
  assert.equal(normal?.receivedSantim, null);
  assert.equal(paymentListItemFromRow(listRow)?.issue, null);
  assert.equal(paymentListItemFromRow(listRow, "duplicate_payment")?.issue, "duplicate_payment");
});

test("detail without a refund", () => {
  const d = paymentDetailFromRow(detailRow);
  assert.ok(d);
  assert.equal(d.refund, null);
  assert.deepEqual(d.purchase, { createdAt: "2026-12-01T00:00:01Z", revokedAt: null });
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
