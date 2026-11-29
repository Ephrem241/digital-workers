import { DEMO_WORKERS, isDemoContentEnabled } from "@/lib/demo-data";
import {
  filterAndSortWorkers,
  paginate,
  type Page,
  type WorkerSearchParams,
} from "@/lib/worker-search";
import type { Category, WorkerSummary } from "@/types";

/** Public workers. Marked demo data in development, none in production for now. */
function listPublicWorkers(): readonly WorkerSummary[] {
  return isDemoContentEnabled() ? DEMO_WORKERS : [];
}

/**
 * Workers shown in "Featured Professionals".
 * Until the backend exists this returns marked demo data in development and
 * nothing in production, so the section is hidden there.
 */
export async function getFeaturedWorkers(): Promise<readonly WorkerSummary[]> {
  return listPublicWorkers().slice(0, 4);
}

/**
 * Search public workers for /browse. Never returns phone numbers: the
 * WorkerSummary type has none, and the future Supabase query reads only the
 * public `workers` table (phone numbers live in `worker_contacts`).
 *
 * When this becomes a Supabase query, filtering, sorting and paging move into
 * SQL and need indexes on category, location and active status.
 */
export async function searchWorkers(
  params: WorkerSearchParams,
  categories: readonly Category[],
): Promise<Page<WorkerSummary>> {
  const categoryNames = Object.fromEntries(categories.map((c) => [c.slug, c.name]));
  return paginate(filterAndSortWorkers(listPublicWorkers(), params, categoryNames), params.page);
}
