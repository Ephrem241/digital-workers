import { test } from "node:test";
import assert from "node:assert/strict";
import {
  customerDetailFromRow,
  customerDisplayName,
  customerListItemFromRow,
  customerPaymentFromRow,
  customerStatusFromParam,
  DISABLE_REASON_MAX,
  readDisableForm,
} from "./admin-customers.ts";

function form(values: Record<string, string>) {
  return { get: (name: string) => values[name] ?? null };
}

test("status filter accepts only known values", () => {
  assert.equal(customerStatusFromParam("active"), "active");
  assert.equal(customerStatusFromParam(["disabled", "active"]), "disabled");
  assert.equal(customerStatusFromParam("admin"), null);
  assert.equal(customerStatusFromParam(undefined), null);
});

test("list rows map with numeric counts", () => {
  const item = customerListItemFromRow({
    id: "a",
    full_name: "Hana",
    email: null,
    created_at: "2026-12-01T00:00:00Z",
    deleted_at: null,
    disabled_at: null,
    purchase_count: "3",
    total_count: "10",
  });
  assert.equal(item.purchaseCount, 3);
  assert.equal(item.email, "");
});

test("detail hides the reason when the account is not disabled", () => {
  const base = {
    id: "a",
    full_name: "Hana",
    email: "h@example.com",
    created_at: "2026-12-01T00:00:00Z",
    deleted_at: null,
    purchase_count: 0,
    disabled_reason: "left over",
    disabled_by_name: "Admin",
    payment_count: "2",
    paid_santim: "15000",
  };
  const enabled = customerDetailFromRow({ ...base, disabled_at: null });
  assert.equal(enabled.disabledReason, null);
  assert.equal(enabled.disabledByName, null);
  assert.equal(enabled.paidSantim, 15000);
  assert.equal(customerDetailFromRow({ ...base, disabled_at: null, paid_santim: null }).paidSantim, null);

  const disabled = customerDetailFromRow({ ...base, disabled_at: "2026-12-02T00:00:00Z" });
  assert.equal(disabled.disabledReason, "left over");
  assert.equal(disabled.disabledByName, "Admin");
});

test("payment rows with unknown status or bad amount are dropped", () => {
  const row = {
    payment_id: "p",
    created_at: "2026-12-01T00:00:00Z",
    amount_santim: 5000,
    status: "succeeded",
    provider: "test",
    provider_reference: "ref",
    worker_id: "w",
    worker_name: "Abebe K.",
    unlocked: true,
    total_count: 1,
  };
  assert.deepEqual(customerPaymentFromRow(row)?.worker, { id: "w", name: "Abebe K." });
  assert.equal(customerPaymentFromRow({ ...row, status: "weird" }), null);
  assert.equal(customerPaymentFromRow({ ...row, amount_santim: 0 }), null);
  assert.equal(customerPaymentFromRow({ ...row, amount_santim: 1.5 }), null);
  assert.equal(customerPaymentFromRow({ ...row, worker_id: null })?.worker, null);
});

test("disable form reads intent and reason", () => {
  assert.deepEqual(readDisableForm(form({ intent: "enable", reason: "ignored" })), {
    ok: true,
    disable: false,
    reason: null,
  });
  assert.deepEqual(readDisableForm(form({ intent: "disable", reason: "  spam   reports " })), {
    ok: true,
    disable: true,
    reason: "spam reports",
  });
  assert.deepEqual(readDisableForm(form({ intent: "disable", reason: "   " })), {
    ok: true,
    disable: true,
    reason: null,
  });
  assert.deepEqual(readDisableForm(form({ intent: "disable", reason: "x".repeat(DISABLE_REASON_MAX + 1) })), {
    ok: false,
    error: "tooLong",
  });
  assert.deepEqual(readDisableForm(form({})), { ok: false, error: "invalidChoice" });
});

test("display name falls back to email, then to the given text", () => {
  assert.equal(customerDisplayName({ fullName: " ", email: "h@example.com" }, "Customer"), "h@example.com");
  assert.equal(customerDisplayName({ fullName: "", email: "" }, "Customer"), "Customer");
  assert.equal(customerDisplayName({ fullName: "Hana", email: "h@example.com" }, "Customer"), "Hana");
});

test("customer ids are Clerk user ids", async () => {
  const { isCustomerId } = await import("./admin-customers.ts");
  assert.equal(isCustomerId("user_2abcDEF123"), true);
  assert.equal(isCustomerId("3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c"), false);
  assert.equal(isCustomerId("user_"), false);
  assert.equal(isCustomerId("user_abc' or 1=1"), false);
  assert.equal(isCustomerId(`user_${"a".repeat(80)}`), false);
  assert.equal(isCustomerId(null), false);
});
