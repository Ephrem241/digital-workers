import "server-only";
import {
  ACCOUNT_PAGE_SIZE,
  contactFromRow,
  pageOffset,
  purchaseFromRow,
  toPage,
  type ContactListRow,
  type Page,
  type PurchaseListRow,
  type PurchaseRecord,
  type UnlockedContact,
} from "@/lib/account";
import { createClient } from "@/lib/supabase/server";

/*
 * The customer dashboard's lists. Both call Postgres functions
 * (list_my_contacts, list_my_purchases) as the signed-in customer; the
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

/** The contacts this customer bought, newest first, with phone numbers. */
export async function listMyContacts(page: number): Promise<ListResult<UnlockedContact>> {
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("list_my_contacts", { p_limit: ACCOUNT_PAGE_SIZE, p_offset: pageOffset(page) });
  if (error) return failure(error.code);
  return { kind: "ok", page: toPage(data as ContactListRow[] | null, page, contactFromRow) };
}

/** This customer's payments, newest first. No phone numbers. */
export async function listMyPurchases(page: number): Promise<ListResult<PurchaseRecord>> {
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("list_my_purchases", { p_limit: ACCOUNT_PAGE_SIZE, p_offset: pageOffset(page) });
  if (error) return failure(error.code);
  return { kind: "ok", page: toPage(data as PurchaseListRow[] | null, page, purchaseFromRow) };
}
