import "server-only";
import { checkoutFromRow, type Checkout, type CheckoutRow, type PaymentMethod } from "@/lib/checkout";
import { createClient } from "@/lib/supabase/server";

/*
 * Checkout reads (spec 0009), as the signed-in customer. The database decides
 * the price, whether the customer may pay, and which methods are offered, so
 * the mobile app gets the same answers from the same functions.
 *
 * Never cache anything from this file: prices being charged, open payments
 * and access are per customer. Call it only inside a <Suspense> boundary.
 *
 * Starting a payment is not here yet. It needs a payment provider (see
 * docs/contact-unlocking.md).
 */

export type CheckoutResult = Checkout | { kind: "signed-out" };

/** The checkout for one worker. The caller has checked the id is a UUID. */
export async function getCheckout(workerId: string): Promise<CheckoutResult> {
  const supabase = await createClient();
  if (!supabase) return { kind: "error" };

  const { data, error } = await supabase
    .rpc("get_checkout", { p_worker_id: workerId })
    .maybeSingle<CheckoutRow>();
  if (error) return error.code === "42501" ? { kind: "signed-out" } : { kind: "error" };
  return checkoutFromRow(data);
}

/** Payment methods switched on in the database. Empty until a provider is integrated. */
export async function listPaymentMethods(): Promise<readonly PaymentMethod[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  // RLS returns enabled providers only.
  const { data, error } = await supabase
    .from("payment_providers")
    .select("code, name, description")
    .order("sort_order")
    .order("code");
  return error ? [] : (data as PaymentMethod[]);
}
