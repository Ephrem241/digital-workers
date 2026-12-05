"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { UnlockFormState } from "@/lib/contact-unlock";
import { ROUTES } from "@/lib/constants";
import { startContactUnlock } from "@/lib/services/contacts";
import { getWorkerProfile } from "@/lib/services/workers";

/**
 * "Unlock Contact" on a worker profile. Only the worker id comes from the
 * browser; the price, access and rate limits are decided in the database.
 */
export async function unlockContact(
  _prev: UnlockFormState,
  formData: FormData,
): Promise<UnlockFormState> {
  const workerId = formData.get("workerId");
  if (typeof workerId !== "string" || workerId.length === 0 || workerId.length > 64) {
    return { result: "not-available" };
  }

  const worker = await getWorkerProfile(workerId);
  if (!worker) return { result: "not-available" };

  const outcome = await startContactUnlock(worker);

  // Step 3 of the flow: log in, then come back to the same worker.
  if (outcome === "signed-out") redirect(ROUTES.loginThen(ROUTES.workerContact(worker.id)));

  // Bought earlier (for example in another tab): reload the panel, which
  // reads the number from the database.
  if (outcome === "already-unlocked") refresh();

  return { result: outcome };
}
