/**
 * Pure helpers for the admin customer pages: filters, the disable form, and
 * mapping rows from the customer RPCs. No Supabase or Next.js imports, so
 * this file can be unit-tested directly.
 *
 * The rules (only customers can be disabled, what disabling blocks) live in
 * supabase/migrations/0006_admin_customers.sql.
 */

import type { PaymentStatus } from "./account.ts";

/** Longest disable reason the database accepts. */
export const DISABLE_REASON_MAX = 300;

/**
 * A customer id is a Clerk user id (`user_` and letters or digits), the same
 * rule as the `profiles_id_is_clerk_id` check in the database. Checked before
 * any query so a bad URL is a plain 404.
 */
export function isCustomerId(id: unknown): id is string {
  return typeof id === "string" && id.length <= 64 && /^user_[A-Za-z0-9]+$/.test(id);
}

export type CustomerStatusFilter = "active" | "disabled";
export const CUSTOMER_STATUS_FILTERS: readonly CustomerStatusFilter[] = ["active", "disabled"];

export type AdminCustomerListItem = {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  /** Set when the account was deleted in Clerk; the row and purchases stay. */
  deletedAt: string | null;
  disabledAt: string | null;
  purchaseCount: number;
};

export type AdminCustomerDetail = AdminCustomerListItem & {
  disabledReason: string | null;
  /** null when not disabled, or the admin who did it has been deleted. */
  disabledByName: string | null;
  paymentCount: number;
  /** Sum of succeeded payments, in santim. */
  /** null when the caller may not see money (no finance permission). */
  paidSantim: number | null;
};

export type AdminCustomerPayment = {
  id: string;
  createdAt: string;
  amountSantim: number;
  status: PaymentStatus;
  provider: string;
  reference: string;
  /** null when the worker has been deleted. */
  worker: { id: string; name: string } | null;
  /** The payment bought a contact (a contact_purchases row exists). */
  unlocked: boolean;
};

/** Row returned by `admin_list_customers`. */
export type AdminCustomerListRow = {
  id: string;
  full_name: string;
  email: string | null;
  created_at: string;
  deleted_at: string | null;
  disabled_at: string | null;
  purchase_count: number | string;
  total_count: number | string;
};

/** Row returned by `admin_get_customer`. */
export type AdminCustomerDetailRow = Omit<AdminCustomerListRow, "total_count"> & {
  disabled_reason: string | null;
  disabled_by_name: string | null;
  payment_count: number | string;
  paid_santim: number | string | null;
};

/** Row returned by `admin_list_customer_payments`. */
export type AdminCustomerPaymentRow = {
  payment_id: string;
  created_at: string;
  amount_santim: number;
  status: string;
  provider: string;
  provider_reference: string;
  worker_id: string | null;
  worker_name: string | null;
  unlocked: boolean;
  total_count: number | string;
};

const PAYMENT_STATUSES: readonly PaymentStatus[] = ["pending", "succeeded", "failed", "cancelled", "refunded"];

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function customerStatusFromParam(value: unknown): CustomerStatusFilter | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return (CUSTOMER_STATUS_FILTERS as readonly unknown[]).includes(raw) ? (raw as CustomerStatusFilter) : null;
}

export function customerListItemFromRow(row: AdminCustomerListRow): AdminCustomerListItem {
  return {
    id: row.id,
    fullName: row.full_name ?? "",
    email: row.email ?? "",
    createdAt: row.created_at,
    deletedAt: row.deleted_at,
    disabledAt: row.disabled_at,
    purchaseCount: num(row.purchase_count),
  };
}

export function customerDetailFromRow(row: AdminCustomerDetailRow): AdminCustomerDetail {
  return {
    ...customerListItemFromRow({ ...row, total_count: 0 }),
    disabledReason: row.disabled_at ? row.disabled_reason : null,
    disabledByName: row.disabled_at ? row.disabled_by_name : null,
    paymentCount: num(row.payment_count),
    paidSantim: row.paid_santim === null ? null : num(row.paid_santim),
  };
}

/** Map a payment row. Rows with an unknown status or a bad amount are dropped. */
export function customerPaymentFromRow(row: AdminCustomerPaymentRow): AdminCustomerPayment | null {
  if (!(PAYMENT_STATUSES as readonly string[]).includes(row.status)) return null;
  if (!Number.isSafeInteger(row.amount_santim) || row.amount_santim <= 0) return null;
  return {
    id: row.payment_id,
    createdAt: row.created_at,
    amountSantim: row.amount_santim,
    status: row.status as PaymentStatus,
    provider: row.provider,
    reference: row.provider_reference,
    worker: row.worker_id && row.worker_name ? { id: row.worker_id, name: row.worker_name } : null,
    unlocked: row.unlocked === true,
  };
}

/**
 * Read the disable / enable form. `disable` comes from the button pressed.
 * The reason is trimmed, whitespace collapsed, and only kept when disabling.
 */
export function readDisableForm(form: { get(name: string): unknown }):
  | { ok: true; disable: boolean; reason: string | null }
  | { ok: false; error: "tooLong" | "invalidChoice" } {
  const intent = form.get("intent");
  if (intent !== "disable" && intent !== "enable") return { ok: false, error: "invalidChoice" };
  if (intent === "enable") return { ok: true, disable: false, reason: null };

  const raw = form.get("reason");
  const reason = (typeof raw === "string" ? raw : "").trim().replace(/\s+/g, " ");
  if (reason.length > DISABLE_REASON_MAX) return { ok: false, error: "tooLong" };
  return { ok: true, disable: true, reason: reason || null };
}

/** Name to show for a customer who has not set one. */
export function customerDisplayName(c: { fullName: string; email: string }, fallback: string): string {
  return c.fullName.trim() || c.email || fallback;
}
