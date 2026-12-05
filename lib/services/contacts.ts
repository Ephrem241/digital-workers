import "server-only";
import {
  contactAccessFromRow,
  isWorkerUuid,
  unlockResultFromRow,
  type ContactAccess,
  type StartUnlockRow,
  type UnlockResult,
  type WorkerContactRow,
} from "@/lib/contact-unlock";
import { createClient } from "@/lib/supabase/server";
import type { WorkerSummary } from "@/types";

/*
 * Contact access and unlocking. Both calls go to Postgres functions
 * (get_worker_contact, start_contact_unlock) as the signed-in customer, so the
 * database decides access, price and rate limits, and the mobile app calls the
 * same functions.
 *
 * Never cache anything from this file: it is per customer and includes phone
 * numbers. Call it only inside a <Suspense> boundary (it reads cookies).
 */

/** What the contact panel should show for this customer and worker. */
export async function getContactAccess(worker: WorkerSummary): Promise<ContactAccess> {
  const supabase = await createClient();
  if (!supabase) return { kind: "unconfigured" };

  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { kind: "signed-out" };

  // Demo workers are not in the database; nobody can have bought them.
  if (worker.isDemo || !isWorkerUuid(worker.id)) return { kind: "locked" };

  const { data, error } = await supabase
    .rpc("get_worker_contact", { p_worker_id: worker.id })
    .maybeSingle<WorkerContactRow>();
  if (error) {
    // 42501: the session expired between the claims check and the call.
    return error.code === "42501" ? { kind: "signed-out" } : { kind: "error" };
  }
  return contactAccessFromRow(data);
}

export type StartUnlockOutcome = UnlockResult | "signed-out";

/**
 * The customer selected "Unlock Contact". Until a payment provider is
 * integrated the best possible answer is "payments-unavailable"; nothing here
 * creates a payment or grants access.
 */
export async function startContactUnlock(worker: WorkerSummary): Promise<StartUnlockOutcome> {
  const supabase = await createClient();
  if (!supabase) return "error";

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return "signed-out";

  if (worker.isDemo || !isWorkerUuid(worker.id)) return "demo";

  const { data, error } = await supabase
    .rpc("start_contact_unlock", { p_worker_id: worker.id })
    .maybeSingle<StartUnlockRow>();
  if (error) return error.code === "42501" ? "signed-out" : "error";
  return unlockResultFromRow(data);
}
