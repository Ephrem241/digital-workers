import "server-only";
import {
  ACCOUNT_PAGE_SIZE,
  contactFromRow,
  pageOffset,
  purchaseDetailFromRow,
  purchaseFromRow,
  savedWorkerFromRow,
  summaryFromRow,
  toPage,
  type ContactListRow,
  type DashboardSummary,
  type DashboardSummaryRow,
  type Page,
  type PurchaseDetail,
  type PurchaseDetailRow,
  type PurchaseListRow,
  type PurchaseRecord,
  type SavedWorker,
  type SavedWorkerRow,
  type UnlockedContact,
} from "@/lib/account";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { inPickedOrder, MAX_COMPARE, type FavoriteSort } from "@/lib/favorites";
import { createClient } from "@/lib/supabase/server";

/*
 * The customer dashboard's reads. Each calls a Postgres function
 * (list_my_contacts, list_my_purchases, list_my_saved_workers,
 * get_my_dashboard_summary, get_my_purchase) as the signed-in customer; the
 * database returns only that customer's rows, so the mobile app can call the
 * same functions.
 *
 * Never cache anything from this file: it is per customer and includes phone
 * numbers. Call it only inside a <Suspense> boundary (it reads cookies).
 */

export type ListResult<T> =
  | { kind: "ok"; page: Page<T> }
  | { kind: "signed-out" }
  | { kind: "rate-limited" }
  | { kind: "error" };

function failure(code: string | undefined): ListResult<never> {
  if (code === "42501") return { kind: "signed-out" };
  if (code === "PT429") return { kind: "rate-limited" };
  return { kind: "error" };
}

/**
 * The contacts this customer bought, newest first, with phone numbers.
 * `limit` is for previews (the overview shows 3); pages use the default.
 */
export async function listMyContacts(
  page: number,
  limit: number = ACCOUNT_PAGE_SIZE,
): Promise<ListResult<UnlockedContact>> {
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("list_my_contacts", { p_limit: limit, p_offset: pageOffset(page, limit) });
  if (error) return failure(error.code);
  return { kind: "ok", page: toPage(data as ContactListRow[] | null, page, contactFromRow, limit) };
}

/** This customer's payments, newest first. No phone numbers. */
export async function listMyPurchases(
  page: number,
  limit: number = ACCOUNT_PAGE_SIZE,
): Promise<ListResult<PurchaseRecord>> {
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("list_my_purchases", { p_limit: limit, p_offset: pageOffset(page, limit) });
  if (error) return failure(error.code);
  return { kind: "ok", page: toPage(data as PurchaseListRow[] | null, page, purchaseFromRow, limit) };
}

/**
 * Workers this customer saved, newest first unless sorted otherwise. Public
 * workers only, no phone numbers. Search and sort run in Postgres.
 */
export async function listMySavedWorkers(
  page: number,
  limit: number = ACCOUNT_PAGE_SIZE,
  { q = "", sort = "recent" }: { q?: string; sort?: FavoriteSort } = {},
): Promise<ListResult<SavedWorker>> {
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("list_my_saved_workers", { p_limit: limit, p_offset: pageOffset(page, limit), p_query: q, p_sort: sort });
  if (error) return failure(error.code);
  return { kind: "ok", page: toPage(data as SavedWorkerRow[] | null, page, savedWorkerFromRow, limit) };
}

export type ComparisonResult =
  | { kind: "ok"; workers: SavedWorker[] }
  | { kind: "signed-out" }
  | { kind: "error" };

/**
 * The workers picked for comparison, in the order picked. The same function
 * as the list: an id this customer has not saved, or that is no longer
 * public, is simply not returned.
 */
export async function getMyComparison(workerIds: readonly string[]): Promise<ComparisonResult> {
  if (workerIds.length === 0) return { kind: "ok", workers: [] };
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("list_my_saved_workers", { p_limit: MAX_COMPARE, p_offset: 0, p_worker_ids: [...workerIds] });
  if (error) return error.code === "42501" ? { kind: "signed-out" } : { kind: "error" };
  const rows = (data ?? []) as SavedWorkerRow[];
  return { kind: "ok", workers: inPickedOrder(workerIds, rows.map(savedWorkerFromRow)) };
}

export type SummaryResult =
  | { kind: "ok"; summary: DashboardSummary }
  | { kind: "signed-out" }
  | { kind: "error" };

/** The four figures on the overview, counted by the database. */
export async function getMyDashboardSummary(): Promise<SummaryResult> {
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("get_my_dashboard_summary")
    .maybeSingle<DashboardSummaryRow>();
  if (error) return error.code === "42501" ? { kind: "signed-out" } : { kind: "error" };
  return { kind: "ok", summary: summaryFromRow(data) };
}

export type PurchaseResult =
  | { kind: "ok"; purchase: PurchaseDetail }
  | { kind: "not-found" }
  | { kind: "signed-out" }
  | { kind: "error" };

/**
 * One of this customer's payments. Someone else's payment and an unknown id
 * both come back as "not-found", so a page cannot tell them apart.
 */
export async function getMyPurchase(paymentId: string): Promise<PurchaseResult> {
  if (!isWorkerUuid(paymentId)) return { kind: "not-found" };
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("get_my_purchase", { p_payment_id: paymentId })
    .maybeSingle<PurchaseDetailRow>();
  if (error) return error.code === "42501" ? { kind: "signed-out" } : { kind: "error" };
  const purchase = data ? purchaseDetailFromRow(data) : null;
  return purchase ? { kind: "ok", purchase } : { kind: "not-found" };
}
