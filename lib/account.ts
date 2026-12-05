/**
 * Pure helpers for the customer dashboard: turning rows from the
 * `list_my_contacts` and `list_my_purchases` RPCs into page data, and paging.
 * No Supabase or Next.js imports, so this file can be unit-tested directly.
 *
 * Who may see which row is decided in Postgres
 * (supabase/migrations/0003_customer_dashboard.sql).
 */

import { isE164 } from "./contact-unlock.ts";

/** Items per page on the dashboard lists. The database caps this at 100. */
export const ACCOUNT_PAGE_SIZE = 20;

/** A contact the customer bought. */
export type UnlockedContact = {
  workerId: string;
  displayName: string;
  profession: string;
  location: string;
  /** False when an admin has hidden the profile. The customer keeps the contact. */
  isListed: boolean;
  /** ISO timestamp of the purchase. */
  unlockedAt: string;
  /** null when an admin has removed the number. */
  phoneE164: string | null;
};

export type PaymentStatus = "pending" | "succeeded" | "failed" | "cancelled" | "refunded";

/** One payment in the customer's purchase history. */
export type PurchaseRecord = {
  paymentId: string;
  /** ISO timestamp the payment was started. */
  createdAt: string;
  amountSantim: number;
  status: PaymentStatus;
  /** The payment provider's reference, for support requests. */
  reference: string;
  /** null when the worker has been deleted. */
  worker: { id: string; displayName: string; profession: string; isListed: boolean } | null;
};

export type Page<T> = { items: T[]; total: number; page: number; totalPages: number };

/** Row returned by the `list_my_contacts` RPC. */
export type ContactListRow = {
  worker_id: string;
  display_name: string;
  profession: string;
  location: string;
  is_listed: boolean;
  unlocked_at: string;
  phone_e164: string | null;
  total_count: number | string;
};

/** Row returned by the `list_my_purchases` RPC. */
export type PurchaseListRow = {
  payment_id: string;
  created_at: string;
  amount_santim: number;
  currency: string;
  status: string;
  provider_reference: string;
  worker_id: string | null;
  display_name: string | null;
  profession: string | null;
  is_listed: boolean | null;
  total_count: number | string;
};

const PAYMENT_STATUSES: readonly PaymentStatus[] = [
  "pending",
  "succeeded",
  "failed",
  "cancelled",
  "refunded",
];

function isPaymentStatus(value: string): value is PaymentStatus {
  return (PAYMENT_STATUSES as readonly string[]).includes(value);
}

/**
 * Read a `?page=` value. Anything that is not a whole number from 1 up
 * becomes page 1. Capped so the offset stays within what the database allows.
 */
export function pageFromParam(raw: unknown): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || !/^\d{1,4}$/.test(value)) return 1;
  const page = Number(value);
  return page >= 1 ? Math.min(page, 5000) : 1;
}

/** Offset for the RPC call. */
export function pageOffset(page: number, pageSize: number = ACCOUNT_PAGE_SIZE): number {
  return (Math.max(1, Math.floor(page)) - 1) * pageSize;
}

/**
 * Build a page from RPC rows. total_count repeats on every row; Postgres
 * bigint arrives as a number or a string depending on the client.
 */
export function toPage<R extends { total_count: number | string }, T>(
  rows: readonly R[] | null | undefined,
  page: number,
  map: (row: R) => T | null,
  pageSize: number = ACCOUNT_PAGE_SIZE,
): Page<T> {
  const list = rows ?? [];
  const total = list.length > 0 ? Number(list[0].total_count) || 0 : 0;
  const items = list.map(map).filter((item): item is T => item !== null);
  return { items, total, page, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Map a `list_my_contacts` row. A malformed phone number is treated as missing. */
export function contactFromRow(row: ContactListRow): UnlockedContact {
  return {
    workerId: row.worker_id,
    displayName: row.display_name,
    profession: row.profession,
    location: row.location,
    isListed: row.is_listed,
    unlockedAt: row.unlocked_at,
    phoneE164: row.phone_e164 && isE164(row.phone_e164) ? row.phone_e164 : null,
  };
}

/** Map a `list_my_purchases` row. Rows with an unknown status or amount are dropped. */
export function purchaseFromRow(row: PurchaseListRow): PurchaseRecord | null {
  if (!isPaymentStatus(row.status)) return null;
  if (!Number.isSafeInteger(row.amount_santim) || row.amount_santim <= 0) return null;
  return {
    paymentId: row.payment_id,
    createdAt: row.created_at,
    amountSantim: row.amount_santim,
    status: row.status,
    reference: row.provider_reference,
    worker:
      row.worker_id && row.display_name
        ? {
            id: row.worker_id,
            displayName: row.display_name,
            profession: row.profession ?? "",
            isListed: row.is_listed === true,
          }
        : null,
  };
}

/** Dates on the dashboard are shown in Ethiopian time, for example "5 December 2026". */
export function formatAccountDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
}
