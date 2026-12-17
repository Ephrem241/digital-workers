import "server-only";
import {
  contactAccessFromRow,
  isWorkerUuid,
  type ContactAccess,
  type WorkerContactRow,
} from "@/lib/contact-unlock";
import { getSignedInUserId } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";
import type { WorkerSummary } from "@/types";

/*
 * Contact access. Calls the Postgres function get_worker_contact as the
 * signed-in customer, so the database decides access and rate limits, and the
 * mobile app calls the same function. Paying is in lib/services/checkout.ts.
 *
 * Never cache anything from this file: it is per customer and includes phone
 * numbers. Call it only inside a <Suspense> boundary (it reads the session).
 */

/** What the contact panel should show for this customer and worker. */
export async function getContactAccess(worker: Pick<WorkerSummary, "id" | "isDemo">): Promise<ContactAccess> {
  const supabase = await createClient();
  if (!supabase) return { kind: "unconfigured" };

  if (!(await getSignedInUserId())) return { kind: "signed-out" };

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
