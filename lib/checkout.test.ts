import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutFromRow, paymentResult, stepStates, type CheckoutRow } from "./checkout.ts";

const id = "3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c";
const row: CheckoutRow = {
  status: "ready",
  price_santim: 5000,
  open_payment_id: null,
  worker_id: id,
  display_name: "Selam A.",
  profession: "Houseworker",
  location: "Addis Ababa",
  years_experience: 4,
  photo_key: null,
  verification_status: "verified",
};

test("checkoutFromRow: payable states carry the worker and the server's price", () => {
  for (const [status, kind] of [
    ["ready", "ready"],
    ["payments_unavailable", "payments-unavailable"],
    ["account_disabled", "account-disabled"],
    ["maintenance", "maintenance"],
  ] as const) {
    const c = checkoutFromRow({ ...row, status });
    assert.equal(c.kind, kind);
    assert.ok("priceSantim" in c && c.priceSantim === 5000);
    assert.ok("worker" in c && c.worker.verified && c.worker.displayName === "Selam A.");
  }
});

test("checkoutFromRow: bought, open and unavailable", () => {
  assert.equal(checkoutFromRow({ ...row, status: "already_unlocked" }).kind, "already-unlocked");
  const open = checkoutFromRow({ ...row, status: "payment_in_progress", open_payment_id: "p1" });
  assert.ok(open.kind === "payment-in-progress" && open.paymentId === "p1");
  assert.deepEqual(checkoutFromRow({ ...row, status: "not_available", worker_id: null, display_name: null }), {
    kind: "not-available",
  });
});

test("checkoutFromRow: anything unexpected is an error, never payable", () => {
  assert.equal(checkoutFromRow(null).kind, "error");
  assert.equal(checkoutFromRow({ ...row, status: "succeeded" }).kind, "error");
  assert.equal(checkoutFromRow({ ...row, status: "payment_in_progress" }).kind, "error");
  assert.equal(checkoutFromRow({ ...row, display_name: null }).kind, "error");
  for (const price_santim of [null, 0, -5000, 50.5, Number.NaN]) {
    assert.equal(checkoutFromRow({ ...row, price_santim }).kind, "error");
  }
});

test("paymentResult: paid needs a succeeded payment and live access", () => {
  const p = (status: "pending" | "succeeded" | "failed" | "cancelled" | "refunded", hasContact = false, needsReview = false) =>
    paymentResult({ status, hasContact, needsReview });
  assert.equal(p("succeeded", true), "paid");
  assert.equal(p("succeeded", false), "review");
  assert.equal(p("pending"), "pending");
  assert.equal(p("failed"), "failed");
  assert.equal(p("cancelled"), "cancelled");
  assert.equal(p("failed", false, true), "review");
  assert.equal(p("succeeded", false, true), "review");
  assert.equal(p("refunded"), "refunded");
  assert.equal(p("refunded", true), "refunded");
  // Access alone, without a succeeded payment, never reads as paid.
  assert.equal(p("pending", true), "pending");
});

test("stepStates: done, current, next", () => {
  assert.deepEqual(stepStates("method").map((s) => s.state), ["done", "current", "next"]);
  assert.deepEqual(stepStates("confirmation").map((s) => s.state), ["done", "done", "current"]);
});
