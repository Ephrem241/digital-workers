import { DEMO_WORKERS, isDemoContentEnabled } from "@/lib/demo-data";
import type { WorkerSummary } from "@/types";

/**
 * Workers shown in "Featured Professionals".
 * Until the backend exists this returns marked demo data in development and
 * nothing in production, so the section is hidden there.
 */
export async function getFeaturedWorkers(): Promise<readonly WorkerSummary[]> {
  return isDemoContentEnabled() ? DEMO_WORKERS : [];
}
