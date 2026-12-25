import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPayment, handleWebhook, MAX_BODY_BYTES, type PaymentDb } from "./process.ts";
import type { PaymentProvider, Verification } from "./provider.ts";
import { findProvider } from "./registry.ts";

/** A provider that exists only in this file. Its "signature" is a fixed header. */
function fakeProvider(answer: Verification | Error): PaymentProvider & { asked: string[] } {
  const asked: string[] = [];
  return {
    code: "fake",
    secretNames: [],
    asked,
    async readWebhook(rawBody, headers) {
      if (headers.get("x-signature") !== "good") return null;
      const body = JSON.parse(rawBody) as { id: string; type?: string; reference?: string };
      return { eventId: body.id, type: body.type ?? "", reference: body.reference ?? null };
    },
    async verifyPayment(reference) {
      asked.push(reference);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

/** Remembers events like the real functions, and every call made. */
function fakeDb(options: { record?: string; failOn?: string; payment?: Record<string, string> | null } = {}) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const finished = new Map<unknown, boolean>();
  const db: PaymentDb = {
    async rpc(name, args) {
      calls.push({ name, args });
      if (name === options.failOn) return { data: null, error: { code: "57P01" } };
      if (name === "begin_payment_event") {
        const state = finished.get(args.p_event_id);
        if (state === undefined) finished.set(args.p_event_id, false);
        return { data: state === undefined ? "new" : state ? "duplicate" : "retry", error: null };
      }
      if (name === "finish_payment_event") finished.set(args.p_event_id, args.p_outcome !== "error");
      if (name === "record_verified_payment") return { data: options.record ?? "recorded", error: null };
      if (name === "get_payment_for_check") return { data: options.payment ? [options.payment] : [], error: null };
      return { data: null, error: null };
    },
  };
  const named = (name: string) => calls.filter((c) => c.name === name).map((c) => c.args);
  return { db, calls, named };
}

const good = new Headers({ "x-signature": "good" });
const body = (extra: object = {}) => JSON.stringify({ id: "e1", type: "charge", reference: "DW-1", ...extra });
const paid: Verification = { state: "paid", transactionId: "t1", amountSantim: 5000, currency: "ETB", mode: "live" };

test("no provider is integrated", () => {
  for (const code of ["telebirr", "cbe_birr", "chapa", "arifpay", ""]) assert.equal(findProvider(code), null);
});

test("an unknown provider is 404 and writes nothing", async () => {
  const { db, calls } = fakeDb();
  assert.equal((await handleWebhook(db, null, body(), good)).status, 404);
  assert.equal(calls.length, 0);
});

test("a bad signature, a broken or a huge body writes nothing", async () => {
  const { db, calls } = fakeDb();
  const p = fakeProvider(paid);
  assert.equal((await handleWebhook(db, p, body(), new Headers({ "x-signature": "bad" }))).status, 400);
  assert.equal((await handleWebhook(db, p, "{", good)).status, 400);
  assert.equal((await handleWebhook(db, p, "x".repeat(MAX_BODY_BYTES + 1), good)).status, 413);
  assert.equal(calls.length, 0);
  assert.deepEqual(p.asked, []);
});

test("a paid payment is recorded with the values of the provider's API", async () => {
  const { db, named } = fakeDb();
  const reply = await handleWebhook(db, fakeProvider(paid), body({ amount: 1, status: "failed" }), good);
  assert.equal(reply.status, 200);
  assert.deepEqual(named("record_verified_payment"), [
    { p_provider: "fake", p_reference: "DW-1", p_transaction_id: "t1", p_amount_santim: 5000, p_currency: "ETB", p_mode: "live" },
  ]);
  assert.equal(named("finish_payment_event")[0].p_outcome, "recorded");
});

test("a webhook that says paid counts for nothing while the API says pending", async () => {
  const { db, named } = fakeDb();
  const reply = await handleWebhook(db, fakeProvider({ state: "pending" }), body({ status: "success" }), good);
  assert.equal(reply.status, 200);
  assert.equal(named("record_verified_payment").length, 0);
  assert.equal(named("finish_payment_event")[0].p_outcome, "still_pending");
});

test("an unpaid payment is closed, never recorded", async () => {
  const { db, named } = fakeDb();
  await handleWebhook(db, fakeProvider({ state: "unpaid", status: "cancelled" }), body(), good);
  assert.equal(named("close_unpaid_payment")[0].p_status, "cancelled");
  assert.equal(named("record_verified_payment").length, 0);
});

test("the same event again does nothing", async () => {
  const { db, named } = fakeDb();
  const p = fakeProvider(paid);
  await handleWebhook(db, p, body(), good);
  assert.equal((await handleWebhook(db, p, body(), good)).status, 200);
  assert.equal(named("record_verified_payment").length, 1);
  assert.equal(p.asked.length, 1);
});

test("a provider that is down answers 500, keeps no message, and is tried again", async () => {
  const { db, named } = fakeDb();
  const reply = await handleWebhook(db, fakeProvider(new Error("Abebe +251911000000")), body(), good);
  assert.equal(reply.status, 500);
  assert.deepEqual(named("finish_payment_event")[0], {
    p_provider: "fake", p_event_id: "e1", p_outcome: "error", p_error_code: "verify_failed",
  });
  assert.equal((await handleWebhook(db, fakeProvider(paid), body(), good)).status, 200);
  assert.equal(named("record_verified_payment").length, 1);
});

test("a database error answers 500", async () => {
  const { db } = fakeDb({ failOn: "record_verified_payment" });
  assert.equal((await handleWebhook(db, fakeProvider(paid), body(), good)).status, 500);
  const first = fakeDb({ failOn: "begin_payment_event" });
  assert.equal((await handleWebhook(first.db, fakeProvider(paid), body(), good)).status, 500);
});

test("an unexpected answer from the database is an error, not a success", async () => {
  const { db } = fakeDb({ record: "surprise" });
  assert.equal((await handleWebhook(db, fakeProvider(paid), body(), good)).status, 500);
});

test("an event without a payment is ignored", async () => {
  const { db, named } = fakeDb();
  const p = fakeProvider(paid);
  assert.equal((await handleWebhook(db, p, JSON.stringify({ id: "e2" }), good)).status, 200);
  assert.equal(named("finish_payment_event")[0].p_outcome, "ignored");
  assert.deepEqual(p.asked, []);
});

test("a check settles an open payment", async () => {
  const { db, named } = fakeDb({ payment: { provider: "fake", provider_reference: "DW-9", status: "pending" } });
  await checkPayment(db, () => fakeProvider(paid), { id: 7, paymentId: "p1" });
  assert.equal(named("begin_payment_event")[0].p_source, "check");
  assert.equal(named("record_verified_payment")[0].p_reference, "DW-9");
});

test("a check does nothing for a payment that is settled or gone", async () => {
  for (const payment of [{ provider: "fake", provider_reference: "DW-9", status: "succeeded" }, null]) {
    const { db, calls } = fakeDb({ payment });
    await checkPayment(db, () => fakeProvider(paid), { id: 7, paymentId: "p1" });
    assert.equal(calls.length, 1);
  }
});

test("a check fails loudly without a provider, or with a bad job", async () => {
  const { db } = fakeDb({ payment: { provider: "gone", provider_reference: "DW-9", status: "pending" } });
  await assert.rejects(checkPayment(db, () => null, { id: 7, paymentId: "p1" }), /not integrated/);
  await assert.rejects(checkPayment(db, () => null, { id: 7, paymentId: 5 }), /Invalid payment_id/);
});
