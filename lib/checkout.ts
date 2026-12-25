/**
 * Pure helpers for checkout (spec 0009): turning the database's answers into
 * page states. No Supabase or Next.js imports, so this file can be
 * unit-tested directly.
 *
 * The rules themselves (the price, who may pay, what counts as paid) live in
 * Postgres: see supabase/migrations/0013_checkout.sql. Nothing here can turn
 * an unknown answer into a success.
 */

import type { PurchaseDetail } from "./account.ts";
import { workerPhotoKey } from "./public-workers.ts";

/** The worker on the checkout page. Public data only, never a phone number. */
export type CheckoutWorker = {
  id: string;
  displayName: string;
  profession: string;
  location: string;
  yearsExperience: number | null;
  /** R2 object key, or null (initials are shown). */
  photo: string | null;
  verified: boolean;
};

export type Checkout =
  /** At least one provider is enabled. */
  | { kind: "ready"; worker: CheckoutWorker; priceSantim: number }
  /** No provider is enabled: nobody can be charged. */
  | { kind: "payments-unavailable"; worker: CheckoutWorker; priceSantim: number }
  /** An admin disabled this account: no new unlocks. */
  | { kind: "account-disabled"; worker: CheckoutWorker; priceSantim: number }
  /** Maintenance mode: no new purchases for anyone (spec 0016). */
  | { kind: "maintenance"; worker: CheckoutWorker; priceSantim: number }
  | { kind: "already-unlocked"; worker: CheckoutWorker }
  /** A payment is open; its result page says what happens next. */
  | { kind: "payment-in-progress"; worker: CheckoutWorker; paymentId: string }
  /** Unknown, hidden, rejected or suspended worker. */
  | { kind: "not-available" }
  | { kind: "error" };

/** A payment method the database has enabled. */
export type PaymentMethod = { code: string; name: string; description: string };

/** Row returned by the `get_checkout` RPC. */
export type CheckoutRow = {
  status: string;
  price_santim: number | null;
  open_payment_id: string | null;
  worker_id: string | null;
  display_name: string | null;
  profession: string | null;
  location: string | null;
  years_experience: number | null;
  photo_key: string | null;
  verification_status: string | null;
};

function workerFromRow(row: CheckoutRow): CheckoutWorker | null {
  if (!row.worker_id || !row.display_name) return null;
  return {
    id: row.worker_id,
    displayName: row.display_name,
    profession: row.profession ?? "",
    location: row.location ?? "",
    yearsExperience: row.years_experience,
    photo: workerPhotoKey(row.worker_id, row.photo_key),
    verified: row.verification_status === "verified",
  };
}

/** Map a `get_checkout` row. Anything unexpected becomes "error". */
export function checkoutFromRow(row: CheckoutRow | null | undefined): Checkout {
  if (!row) return { kind: "error" };
  if (row.status === "not_available") return { kind: "not-available" };

  const worker = workerFromRow(row);
  if (!worker) return { kind: "error" };

  switch (row.status) {
    case "already_unlocked":
      return { kind: "already-unlocked", worker };
    case "payment_in_progress":
      return row.open_payment_id
        ? { kind: "payment-in-progress", worker, paymentId: row.open_payment_id }
        : { kind: "error" };
    case "ready":
    case "payments_unavailable":
    case "account_disabled":
    case "maintenance": {
      const priceSantim = row.price_santim;
      if (priceSantim === null || !Number.isSafeInteger(priceSantim) || priceSantim <= 0) return { kind: "error" };
      const kind =
        row.status === "ready"
          ? "ready"
          : row.status === "account_disabled"
            ? "account-disabled"
            : row.status === "maintenance"
              ? "maintenance"
              : "payments-unavailable";
      return { kind, worker, priceSantim };
    }
    default:
      return { kind: "error" };
  }
}

/** What the payment result page shows. */
export type PaymentResult = "pending" | "paid" | "failed" | "cancelled" | "review" | "refunded";

/**
 * Read from the stored payment, never from the URL. "paid" needs both a
 * succeeded payment and live access; a succeeded payment without access is
 * something an admin has to look at.
 */
export function paymentResult(
  p: Pick<PurchaseDetail, "status" | "hasContact" | "needsReview">,
): PaymentResult {
  if (p.status === "refunded") return "refunded";
  if (p.needsReview) return "review";
  if (p.status === "succeeded") return p.hasContact ? "paid" : "review";
  return p.status;
}

export const CHECKOUT_STEPS = ["summary", "method", "confirmation"] as const;
export type CheckoutStep = (typeof CHECKOUT_STEPS)[number];
export type StepState = "done" | "current" | "next";

/** The progress indicator: which steps are behind, at and ahead of `current`. */
export function stepStates(current: CheckoutStep): { step: CheckoutStep; state: StepState }[] {
  const at = CHECKOUT_STEPS.indexOf(current);
  return CHECKOUT_STEPS.map((step, i) => ({ step, state: i < at ? "done" : i === at ? "current" : "next" }));
}
