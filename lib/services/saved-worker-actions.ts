"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/constants";
import { clearSavedWorkers, setWorkerSaved, type SaveOutcome } from "@/lib/services/saved-workers";

export type ToggleSavedResult = { ok: true } | { ok: false; outcome: Exclude<SaveOutcome, "ok" | "signed-out"> };

/**
 * The heart button. Only the worker id and the wanted state come from the
 * browser; whether the change is allowed is decided in the database.
 * Signed out, the customer logs in and comes back to the same worker.
 */
export async function toggleSavedWorker(workerId: unknown, save: unknown): Promise<ToggleSavedResult> {
  if (typeof workerId !== "string" || workerId.length > 64 || typeof save !== "boolean") {
    return { ok: false, outcome: "not-available" };
  }

  const outcome = await setWorkerSaved(workerId, save);
  if (outcome === "signed-out") redirect(ROUTES.loginThen(ROUTES.worker(workerId)));
  if (outcome !== "ok") return { ok: false, outcome };

  // Counts and lists on the current page read the database again.
  refresh();
  return { ok: true };
}

/** "Clear All" on the favorites page. Takes nothing from the browser. */
export async function clearAllSavedWorkers(): Promise<ToggleSavedResult> {
  const outcome = await clearSavedWorkers();
  if (outcome === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountFavorites));
  if (outcome !== "ok") return { ok: false, outcome };

  refresh();
  return { ok: true };
}
