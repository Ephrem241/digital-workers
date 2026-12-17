import { unstable_rethrow } from "next/navigation";
import type { ToggleSavedResult } from "@/lib/services/saved-worker-actions";

/**
 * Wait for a saved-worker Server Action. A lost connection becomes the normal
 * "couldn't update" message instead of crashing the page; Next.js's own
 * signals (the redirect to log in) pass through.
 */
export async function settleSavedAction(action: Promise<ToggleSavedResult>): Promise<ToggleSavedResult> {
  try {
    return await action;
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, outcome: "error" };
  }
}
