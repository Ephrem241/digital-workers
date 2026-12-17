/**
 * Pure helpers for the admin payment pages: filters, row mappers and the
 * refund form. No Supabase or Next.js imports, so this file can be
 * unit-tested directly.
 *
 * The rules (only paid payments can be refunded, the amount comes from the
 * payment, what "remove access" does) live in
 * supabase/migrations/0007_admin_payments_and_refunds.sql.
 */

import type { PaymentStatus } from "./account.ts";

/** Longest refund reason and reference the database accepts. */
export const REFUND_REASON_MAX = 500;
export const REFUND_REFERENCE_MAX = 200;

export const PAYMENT_STATUS_FILTERS: readonly PaymentStatus[] = [
  "pending",
  "succeeded",
  "failed",
  "cancelled",
  "refunded",
];

/**
 * What the payment did for the customer's access:
 * unlocked (purchase recorded and live), revoked (removed with a refund),
 * none (no purchase recorded, for example a failed payment).
 */
export type PaymentAccess = "unlocked" | "revoked" | "none";

type Person = { id: string; name: string; email: string };

export type AdminPaymentListItem = {
  id: string;
  createdAt: string;
  amountSantim: number;
  status: PaymentStatus;
  provider: string;
  reference: string;
  /** null when the account has been deleted. */
  customer: Person | null;
  /** null when the worker has been deleted. */
  worker: { id: string; name: string } | null;
  access: PaymentAccess;
  /** Why a verified payment needs an admin (payments.issue), or null. */
  issue: string | null;
};

/** The review columns of `payments`, read by admins through RLS. */
export type PaymentIssueRow = { id: string; issue: string | null; received_santim: number | null };

export type AdminRefund = {
  amountSantim: number;
  reason: string;
  reference: string | null;
  revokedAccess: boolean;
  /** null when the admin's account has been deleted. */
  recordedByName: string | null;
  createdAt: string;
};

export type AdminPaymentDetail = Omit<AdminPaymentListItem, "access"> & {
  currency: string;
  updatedAt: string;
  succeededAt: string | null;
  refundedAt: string | null;
  /** The contact purchase this payment paid for, if one was recorded. */
  purchase: { createdAt: string; revokedAt: string | null } | null;
  refund: AdminRefund | null;
  /** What the provider says was paid, when it was not the price. */
  receivedSantim: number | null;
};

/** Row returned by `admin_list_payments`. */
export type AdminPaymentListRow = {
  payment_id: string;
  created_at: string;
  amount_santim: number;
  status: string;
  provider: string;
  provider_reference: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  worker_id: string | null;
  worker_name: string | null;
  access: string;
  total_count: number | string;
};

/** Row returned by `admin_get_payment`. */
export type AdminPaymentDetailRow = Omit<AdminPaymentListRow, "access" | "total_count"> & {
  updated_at: string;
  succeeded_at: string | null;
  refunded_at: string | null;
  currency: string;
  purchase_created_at: string | null;
  purchase_revoked_at: string | null;
  refund_amount_santim: number | null;
  refund_reason: string | null;
  refund_reference: string | null;
  refund_revoked_access: boolean | null;
  refund_recorded_by_name: string | null;
  refund_created_at: string | null;
};

function isPaymentStatus(value: unknown): value is PaymentStatus {
  return (PAYMENT_STATUS_FILTERS as readonly unknown[]).includes(value);
}

function isAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function paymentStatusFromParam(value: unknown): PaymentStatus | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return isPaymentStatus(raw) ? raw : null;
}

/** Only a paid payment can be refunded (the database checks this too). */
export function canRefund(status: PaymentStatus): boolean {
  return status === "succeeded";
}

function customerFromRow(row: Pick<AdminPaymentListRow, "customer_id" | "customer_name" | "customer_email">): Person | null {
  if (!row.customer_id) return null;
  return { id: row.customer_id, name: (row.customer_name ?? "").trim(), email: row.customer_email ?? "" };
}

function workerFromRow(row: Pick<AdminPaymentListRow, "worker_id" | "worker_name">) {
  return row.worker_id && row.worker_name ? { id: row.worker_id, name: row.worker_name } : null;
}

/** Map a list row. Rows with an unknown status or a bad amount are dropped. */
export function paymentListItemFromRow(
  row: AdminPaymentListRow,
  issue: string | null = null,
): AdminPaymentListItem | null {
  if (!isPaymentStatus(row.status) || !isAmount(row.amount_santim)) return null;
  const access: PaymentAccess = row.access === "unlocked" || row.access === "revoked" ? row.access : "none";
  return {
    id: row.payment_id,
    createdAt: row.created_at,
    amountSantim: row.amount_santim,
    status: row.status,
    provider: row.provider,
    reference: row.provider_reference,
    customer: customerFromRow(row),
    worker: workerFromRow(row),
    access,
    issue,
  };
}

/** Map the detail row. null when the row is unusable. */
export function paymentDetailFromRow(
  row: AdminPaymentDetailRow,
  review: PaymentIssueRow | null = null,
): AdminPaymentDetail | null {
  if (!isPaymentStatus(row.status) || !isAmount(row.amount_santim)) return null;
  const refund: AdminRefund | null =
    row.refund_created_at && isAmount(row.refund_amount_santim)
      ? {
          amountSantim: row.refund_amount_santim,
          reason: row.refund_reason ?? "",
          reference: row.refund_reference,
          revokedAccess: row.refund_revoked_access === true,
          recordedByName: row.refund_recorded_by_name,
          createdAt: row.refund_created_at,
        }
      : null;
  return {
    id: row.payment_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    succeededAt: row.succeeded_at,
    refundedAt: row.refunded_at,
    amountSantim: row.amount_santim,
    currency: row.currency,
    status: row.status,
    provider: row.provider,
    reference: row.provider_reference,
    customer: customerFromRow(row),
    worker: workerFromRow(row),
    purchase: row.purchase_created_at
      ? { createdAt: row.purchase_created_at, revokedAt: row.purchase_revoked_at }
      : null,
    refund,
    // A refund settles the issue.
    issue: row.status === "refunded" ? null : (review?.issue ?? null),
    receivedSantim:
      review?.received_santim != null && review.received_santim !== row.amount_santim ? review.received_santim : null,
  };
}

export type RefundFormValues = { reason: string; reference: string; revokeAccess: boolean };
export type RefundFieldError = "required" | "tooLong";

/**
 * Read the refund form. The reason is required; the reference is optional.
 * The admin must tick that the money has been returned, because recording a
 * refund here sends no money. "Remove access" is off unless ticked.
 * The amount is never read: the database takes it from the payment.
 */
export function readRefundForm(form: { get(name: string): unknown }):
  | { ok: true; value: { reason: string; reference: string | null; revokeAccess: boolean } }
  | {
      ok: false;
      errors: Partial<Record<"reason" | "reference" | "confirm", RefundFieldError>>;
      values: RefundFormValues;
    } {
  const text = (name: string) => {
    const raw = form.get(name);
    return (typeof raw === "string" ? raw : "").trim().replace(/\s+/g, " ");
  };
  const reason = text("reason");
  const reference = text("reference");
  const revokeAccess = form.get("revokeAccess") === "on";
  const confirmed = form.get("confirmReturned") === "on";

  const errors: Partial<Record<"reason" | "reference" | "confirm", RefundFieldError>> = {};
  if (!reason) errors.reason = "required";
  else if (reason.length > REFUND_REASON_MAX) errors.reason = "tooLong";
  if (reference.length > REFUND_REFERENCE_MAX) errors.reference = "tooLong";
  if (!confirmed) errors.confirm = "required";

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, values: { reason, reference, revokeAccess } };
  }
  return { ok: true, value: { reason, reference: reference || null, revokeAccess } };
}

/** Name to show for a payment's customer. */
export function paymentCustomerName(customer: Person | null, unnamed: string, deleted: string): string {
  if (!customer) return deleted;
  return customer.name || customer.email || unnamed;
}
