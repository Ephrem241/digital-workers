/**
 * The flow every provider shares. The database is passed in, so this file is
 * unit-tested with a fake one. A webhook is only a hint that something
 * happened: what counts is verifyPayment, the answer of the provider's API.
 */
import type { PaymentProvider } from "./provider.ts";

/** The part of supabase-js used here, with the service role. */
export type PaymentDb = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string } | null }>;
};

export type Outcome =
  | "recorded"
  | "already_recorded"
  | "needs_review"
  | "closed"
  | "still_pending"
  | "unknown_reference"
  | "ignored";

/** The largest webhook body we read. */
export const MAX_BODY_BYTES = 64 * 1024;

/** An error whose message is safe to store and log: a code, never a payload. */
export class PaymentError extends Error {}

async function call(db: PaymentDb, name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new PaymentError(`${name}:${error.code ?? "unknown"}`);
  return data;
}

/** Ask the provider about one payment and store the answer. */
export async function settle(db: PaymentDb, provider: PaymentProvider, reference: string): Promise<Outcome> {
  let answer;
  try {
    answer = await provider.verifyPayment(reference);
  } catch {
    // The provider's own message could hold personal data.
    throw new PaymentError("verify_failed");
  }

  if (answer.state === "pending") return "still_pending";

  if (answer.state === "unpaid") {
    await call(db, "close_unpaid_payment", {
      p_provider: provider.code,
      p_reference: reference,
      p_status: answer.status,
    });
    return "closed";
  }

  const result = await call(db, "record_verified_payment", {
    p_provider: provider.code,
    p_reference: reference,
    p_transaction_id: answer.transactionId,
    p_amount_santim: answer.amountSantim,
    p_currency: answer.currency,
    p_mode: answer.mode,
  });
  if (
    result === "recorded" ||
    result === "already_recorded" ||
    result === "needs_review" ||
    result === "unknown_reference"
  ) {
    return result;
  }
  throw new PaymentError("record_verified_payment:unexpected");
}

type Event = { eventId: string; type: string; reference: string | null; source: "webhook" | "check" };

/** Log one event, handle it unless it was already finished, and log the result. */
export async function handleEvent(
  db: PaymentDb,
  provider: PaymentProvider,
  event: Event,
): Promise<Outcome | "duplicate"> {
  const seen = await call(db, "begin_payment_event", {
    p_provider: provider.code,
    p_event_id: event.eventId,
    p_source: event.source,
    p_event_type: event.type,
    p_reference: event.reference,
  });
  if (seen === "duplicate") return "duplicate";

  const finish = (outcome: Outcome | "error", code: string | null = null) =>
    call(db, "finish_payment_event", {
      p_provider: provider.code,
      p_event_id: event.eventId,
      p_outcome: outcome,
      p_error_code: code,
    });

  let outcome: Outcome;
  try {
    outcome = event.reference ? await settle(db, provider, event.reference) : "ignored";
  } catch (e) {
    const error = e instanceof PaymentError ? e : new PaymentError("unknown");
    // Keep the first error if storing it fails too.
    await finish("error", error.message).catch(() => undefined);
    throw error;
  }
  await finish(outcome);
  return outcome;
}

type Reply = { status: number; body: Record<string, unknown> };

/** One webhook request. 500 makes the provider send it again. */
export async function handleWebhook(
  db: PaymentDb,
  provider: PaymentProvider | null,
  rawBody: string,
  headers: Headers,
): Promise<Reply> {
  if (!provider) return { status: 404, body: { error: "unknown_provider" } };
  if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) return { status: 413, body: { error: "too_large" } };

  const event = await provider.readWebhook(rawBody, headers).catch(() => null);
  if (!event) return { status: 400, body: { error: "invalid_signature" } };

  try {
    await handleEvent(db, provider, { ...event, source: "webhook" });
    return { status: 200, body: { ok: true } };
  } catch (e) {
    // PaymentError messages are codes only.
    console.error("payment webhook failed", provider.code, e instanceof PaymentError ? e.message : "unknown");
    return { status: 500, body: { error: "not_processed" } };
  }
}

/** One payment_check job from the outbox. Throws so the outbox retries it. */
export async function checkPayment(
  db: PaymentDb,
  find: (code: string) => PaymentProvider | null,
  job: { id: number; paymentId: unknown },
): Promise<void> {
  if (typeof job.paymentId !== "string") throw new PaymentError("Invalid payment_id in payload");
  const rows = await call(db, "get_payment_for_check", { p_id: job.paymentId });
  const payment = (rows as { provider: string; provider_reference: string; status: string }[] | null)?.[0];
  // Already answered by a webhook, or gone: nothing to check.
  if (!payment || payment.status !== "pending") return;

  const provider = find(payment.provider);
  if (!provider) throw new PaymentError("This payment provider is not integrated");
  await handleEvent(db, provider, {
    // With the minute, because an admin can run the same job again.
    eventId: `check:${job.id}:${new Date().toISOString().slice(0, 16)}`,
    type: "check",
    reference: payment.provider_reference,
    source: "check",
  });
}
