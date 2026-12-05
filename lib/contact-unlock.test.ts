import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contactAccessFromRow,
  formatPhone,
  isWorkerUuid,
  telHref,
  unlockResultFromRow,
} from "./contact-unlock.ts";

test("only UUIDs are treated as real worker ids", () => {
  assert.equal(isWorkerUuid("3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c"), true);
  assert.equal(isWorkerUuid("demo-mekdes-t"), false);
  assert.equal(isWorkerUuid(""), false);
  assert.equal(isWorkerUuid("3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c' or 1=1"), false);
});

test("contact rows map to panel states", () => {
  assert.deepEqual(contactAccessFromRow({ status: "unlocked", phone_e164: "+251911234567" }), {
    kind: "unlocked",
    phoneE164: "+251911234567",
  });
  assert.deepEqual(contactAccessFromRow({ status: "locked", phone_e164: null }), { kind: "locked" });
  assert.deepEqual(contactAccessFromRow({ status: "missing", phone_e164: null }), { kind: "missing" });
  assert.deepEqual(contactAccessFromRow({ status: "rate_limited", phone_e164: null }), {
    kind: "rate-limited",
  });
});

test("unexpected contact rows never show a number", () => {
  assert.deepEqual(contactAccessFromRow(null), { kind: "error" });
  assert.deepEqual(contactAccessFromRow(undefined), { kind: "error" });
  assert.deepEqual(contactAccessFromRow({ status: "unlocked", phone_e164: null }), { kind: "error" });
  assert.deepEqual(contactAccessFromRow({ status: "unlocked", phone_e164: "<script>" }), { kind: "error" });
  assert.deepEqual(contactAccessFromRow({ status: "paid", phone_e164: "+251911234567" }), { kind: "error" });
});

test("unlock rows map to results, with no success state", () => {
  assert.equal(unlockResultFromRow({ status: "payments_unavailable", price_santim: 5000 }), "payments-unavailable");
  assert.equal(unlockResultFromRow({ status: "already_unlocked", price_santim: null }), "already-unlocked");
  assert.equal(unlockResultFromRow({ status: "not_available", price_santim: null }), "not-available");
  assert.equal(unlockResultFromRow({ status: "account_disabled", price_santim: null }), "account-disabled");
  assert.equal(unlockResultFromRow({ status: "rate_limited", price_santim: null }), "rate-limited");
  assert.equal(unlockResultFromRow({ status: "succeeded", price_santim: 5000 }), "error");
  assert.equal(unlockResultFromRow(null), "error");
});

test("formats Ethiopian numbers and leaves others as stored", () => {
  assert.equal(formatPhone("+251911234567"), "+251 91 123 4567");
  assert.equal(formatPhone("+254712345678"), "+254712345678");
});

test("tel links only for valid E.164 numbers", () => {
  assert.equal(telHref("+251911234567"), "tel:+251911234567");
  assert.equal(telHref("0911234567"), null);
  assert.equal(telHref("javascript:alert(1)"), null);
});
