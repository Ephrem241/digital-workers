/**
 * What every payment provider implements (spec 0014). One file per provider,
 * added to registry.ts. A provider only talks to its own API: amounts,
 * duplicates and access are decided by record_verified_payment in Postgres.
 */

export type PaymentMode = "test" | "live";

/** What a genuine webhook is about. Its status and amount are never read. */
export type WebhookEvent = {
  /** The provider's id for this event; the same event sent again has the same id. */
  eventId: string;
  type: string;
  /** Our reference (payments.provider_reference), or null when it has none. */
  reference: string | null;
};

/** What the provider's own API says about one payment. */
export type Verification =
  | {
      state: "paid";
      transactionId: string;
      /** What was paid, in santim (1 birr = 100 santim). */
      amountSantim: number;
      currency: string;
      mode: PaymentMode;
    }
  | { state: "unpaid"; status: "failed" | "cancelled" }
  | { state: "pending" };

export interface PaymentProvider {
  /** Same as payment_providers.code. */
  readonly code: string;
  /** Names of the Edge Function secrets it needs. Settings shows only whether each one is set. */
  readonly secretNames: readonly string[];
  /**
   * Check the signature on the raw body and read the event. Returns null when
   * the signature is missing or wrong, or the body cannot be read. Compare
   * signatures in constant time (safeEqual in media-rules.ts).
   */
  readWebhook(rawBody: string, headers: Headers): Promise<WebhookEvent | null>;
  /** Ask the provider's API. Throws when it cannot be reached or answers nonsense. */
  verifyPayment(reference: string): Promise<Verification>;
}
