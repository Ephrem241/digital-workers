import "server-only";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { getSignedInUserId } from "@/lib/services/auth";
import { createClient } from "@/lib/supabase/server";

/*
 * Saved (favourite) workers. Reads and writes go through Postgres functions
 * (is_worker_saved, save_worker, unsave_worker, clear_my_saved_workers) as the signed-in customer, so
 * the database enforces who may save what, the 200 limit and the rate limit,
 * and the mobile app calls the same functions.
 *
 * Never cache anything from this file: it is per customer. Call it only
 * inside a <Suspense> boundary (it reads the session).
 */

export type SavedState = "saved" | "not-saved" | "signed-out" | "unavailable";

/** Has the signed-in customer saved this worker? */
export async function getSavedState(workerId: string): Promise<SavedState> {
  if (!isWorkerUuid(workerId)) return "unavailable";
  const supabase = await createClient();
  if (!supabase) return "unavailable";
  if (!(await getSignedInUserId())) return "signed-out";

  const { data, error } = await supabase.rpc("is_worker_saved", { p_worker_id: workerId });
  if (error) return error.code === "42501" ? "signed-out" : "unavailable";
  return data === true ? "saved" : "not-saved";
}

export type SaveOutcome = "ok" | "signed-out" | "rate-limited" | "full" | "not-available" | "error";

/** Save or remove a worker. The database decides whether it is allowed. */
export async function setWorkerSaved(workerId: string, save: boolean): Promise<SaveOutcome> {
  if (!isWorkerUuid(workerId)) return "not-available";
  const supabase = await createClient();
  if (!supabase) return "error";
  if (!(await getSignedInUserId())) return "signed-out";

  const { error } = await supabase.rpc(save ? "save_worker" : "unsave_worker", {
    p_worker_id: workerId,
  });
  return outcomeOf(error);
}

/** Remove every saved worker. Purchases are not touched. */
export async function clearSavedWorkers(): Promise<SaveOutcome> {
  const supabase = await createClient();
  if (!supabase) return "error";
  if (!(await getSignedInUserId())) return "signed-out";

  const { error } = await supabase.rpc("clear_my_saved_workers");
  return outcomeOf(error);
}

function outcomeOf(error: { code?: string } | null): SaveOutcome {
  if (!error) return "ok";
  switch (error.code) {
    case "42501":
      return "signed-out";
    case "PT429":
      return "rate-limited";
    case "PT400":
      return "full";
    case "P0002":
      return "not-available";
    default:
      return "error";
  }
}
