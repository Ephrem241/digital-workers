import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { CACHE_TAGS } from "@/lib/constants";
import { HOME_WORKERS_CACHE_LIFE } from "@/lib/home";
import { DEMO_WORKER_PROFILES, DEMO_WORKERS, isDemoContentEnabled } from "@/lib/demo-data";
import {
  categoryCountArgs,
  countsFromRows,
  lastPage,
  PUBLIC_PROFILE_COLUMNS,
  searchRpcArgs,
  totalFromRows,
  workerProfileFromRow,
  workerSummaryFromRow,
  type CategoryCountRow,
  type PublicWorkerProfileRow,
  type PublicWorkerRow,
} from "@/lib/public-workers";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createPublicClient } from "@/lib/supabase/public";
import { pickSimilarWorkers } from "@/lib/worker-profile";
import {
  countByCategory,
  DEFAULT_SEARCH,
  filterAndSortWorkers,
  paginate,
  type Page,
  type WorkerSearchParams,
} from "@/lib/worker-search";
import type { Category, WorkerProfile, WorkerSummary } from "@/types";

/*
 * Public worker reads for the landing page, /browse and /workers/[id].
 *
 * Data source:
 * - Supabase configured: real workers, read with the session-less client, so
 *   RLS (0005) decides who is public: listed with consent, not rejected or
 *   suspended, in an active category. Never phone numbers: those are in
 *   worker_contacts, which nothing here reads.
 * - Supabase not configured: marked demo data in development, nothing in
 *   production. Demo data never reaches production pages.
 *
 * Caching (public, the same for every visitor):
 * - Up to 60 s stale; 0 s after an admin edit, because every admin worker
 *   write calls updateTag(CACHE_TAGS.workers).
 * - Landing page reads (featured workers, verified count) use
 *   HOME_WORKERS_CACHE_LIFE instead: the server still refreshes them every
 *   60 s, but a browser may reuse them for up to 5 minutes, which keeps them
 *   in the App Shell of / (see lib/home.ts).
 * - Browse category counts (facet counts, spec 0003) are cached the same way
 *   and also tagged with CACHE_TAGS.categories, since a category edit
 *   changes them too.
 * - Cached functions throw on database errors, so a failure is never cached.
 */

const WORKERS_CACHE_LIFE = { stale: 60, revalidate: 60, expire: 3600 } as const;
const FEATURED_COUNT = 5;

/** Demo workers when Supabase is not configured and demo content is allowed. */
function demoWorkers(): readonly WorkerSummary[] | null {
  if (getSupabaseConfig()) return null;
  return isDemoContentEnabled() ? DEMO_WORKERS.filter((w) => w.verificationStatus === "verified") : [];
}

type RpcArgs = ReturnType<typeof searchRpcArgs> & { p_exclude_id?: string };

async function runSearch(args: RpcArgs): Promise<{ items: WorkerSummary[]; total: number }> {
  const supabase = createPublicClient();
  const config = getSupabaseConfig();
  if (!supabase || !config) return { items: [], total: 0 };

  const { data, error } = await supabase.rpc("search_public_workers", args);
  if (error) throw new Error(`search_public_workers failed (${error.code ?? "unknown"})`);
  const rows = (data ?? []) as PublicWorkerRow[];
  return { items: rows.map((r) => workerSummaryFromRow(r)), total: totalFromRows(rows) };
}

async function featuredWorkersCached(): Promise<WorkerSummary[]> {
  "use cache";
  cacheLife(HOME_WORKERS_CACHE_LIFE);
  cacheTag(CACHE_TAGS.workers);
  const { items } = await runSearch(searchRpcArgs(DEFAULT_SEARCH, 1, FEATURED_COUNT));
  return items;
}

/**
 * Workers shown in "Featured Professionals": the first few in the
 * recommended order. An empty list hides the section, which is also what
 * happens if the database cannot be reached (the rest of the page still loads).
 */
export async function getFeaturedWorkers(): Promise<readonly WorkerSummary[]> {
  const demo = demoWorkers();
  if (demo) return demo.slice(0, FEATURED_COUNT);
  try {
    return await featuredWorkersCached();
  } catch (error) {
    console.error("Featured workers unavailable:", error);
    return [];
  }
}

async function verifiedWorkerCountCached(): Promise<number> {
  "use cache";
  cacheLife(HOME_WORKERS_CACHE_LIFE);
  cacheTag(CACHE_TAGS.workers);
  // One row is enough: the RPC reports the total number of matches.
  const { total } = await runSearch(searchRpcArgs(DEFAULT_SEARCH, 1, 1));
  return total;
}

/**
 * Number of verified public workers, for the hero trust indicator. Null when
 * it is unknown (no database, demo data, or the database failed), so the page
 * never shows an invented or demo number.
 */
export async function getVerifiedWorkerCount(): Promise<number | null> {
  if (!getSupabaseConfig()) return null;
  try {
    return await verifiedWorkerCountCached();
  } catch (error) {
    console.error("Verified worker count unavailable:", error);
    return null;
  }
}

async function searchWorkersCached(params: WorkerSearchParams): Promise<Page<WorkerSummary>> {
  "use cache";
  cacheLife(WORKERS_CACHE_LIFE);
  cacheTag(CACHE_TAGS.workers);

  const first = await runSearch(searchRpcArgs(params));
  if (first.items.length > 0 || params.page === 1) {
    return { items: first.items, total: first.total, page: params.page, totalPages: lastPage(first.total) };
  }

  // Past the last page (for example after workers were hidden): show the
  // last page instead, as the demo version did.
  const probe = await runSearch(searchRpcArgs(params, 1, 1));
  if (probe.total === 0) return { items: [], total: 0, page: 1, totalPages: 1 };
  const page = lastPage(probe.total);
  const last = await runSearch(searchRpcArgs(params, page));
  return { items: last.items, total: last.total, page, totalPages: lastPage(last.total) };
}

/** The view never changes which workers match: keep it out of cache keys. */
function withoutView(params: WorkerSearchParams): WorkerSearchParams {
  return { ...params, view: DEFAULT_SEARCH.view };
}

/**
 * Search public workers for /browse. Filtering, sorting and paging run in
 * Postgres (`search_public_workers`, indexed; see 0002, 0005 and 0008).
 */
export async function searchWorkers(
  params: WorkerSearchParams,
  categories: readonly Category[],
): Promise<Page<WorkerSummary>> {
  const demo = demoWorkers();
  if (demo) {
    const categoryNames = Object.fromEntries(categories.map((c) => [c.slug, c.name]));
    return paginate(filterAndSortWorkers(demo, params, categoryNames), params.page);
  }
  return searchWorkersCached(withoutView(params));
}

async function categoryCountsCached(params: WorkerSearchParams): Promise<Record<string, number>> {
  "use cache";
  cacheLife(WORKERS_CACHE_LIFE);
  cacheTag(CACHE_TAGS.workers, CACHE_TAGS.categories);

  const supabase = createPublicClient();
  if (!supabase) return {};
  const { data, error } = await supabase.rpc("public_worker_category_counts", categoryCountArgs(params));
  if (error) throw new Error(`public_worker_category_counts failed (${error.code ?? "unknown"})`);
  return countsFromRows((data ?? []) as CategoryCountRow[]);
}

/**
 * For each category, how many public workers match every other filter
 * (facet counts, so ticking a category never hides the others' numbers).
 * Null when the counts cannot be read: the filter then shows categories
 * without numbers and the search still works.
 */
export async function getCategoryCounts(
  params: WorkerSearchParams,
  categories: readonly Category[],
): Promise<Readonly<Record<string, number>> | null> {
  const demo = demoWorkers();
  if (demo) {
    const categoryNames = Object.fromEntries(categories.map((c) => [c.slug, c.name]));
    return countByCategory(demo, params, categoryNames);
  }
  try {
    // Only the filters the counts depend on form the cache key.
    return await categoryCountsCached({ ...DEFAULT_SEARCH, ...pickCountFilters(params) });
  } catch (error) {
    console.error("Category counts unavailable:", error);
    return null;
  }
}

function pickCountFilters(p: WorkerSearchParams): Partial<WorkerSearchParams> {
  return {
    q: p.q,
    location: p.location,
    minExperience: p.minExperience,
    availability: p.availability,
  };
}

async function workerProfileCached(id: string): Promise<WorkerProfile | null> {
  "use cache";
  cacheLife(WORKERS_CACHE_LIFE);
  cacheTag(CACHE_TAGS.workers);

  const supabase = createPublicClient();
  const config = getSupabaseConfig();
  if (!supabase || !config) return null;

  const { data, error } = await supabase
    .from("workers")
    .select(PUBLIC_PROFILE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Worker profile read failed (${error.code ?? "unknown"})`);
  if (!data) return null;
  return workerProfileFromRow(data as unknown as PublicWorkerProfileRow);
}

/**
 * One public worker profile for /workers/[id], or null if there is no such
 * public worker (unknown, hidden, rejected, suspended or in an inactive
 * category). Never returns a phone number.
 */
export async function getWorkerProfile(id: string): Promise<WorkerProfile | null> {
  if (!getSupabaseConfig()) {
    if (!isDemoContentEnabled()) return null;
    return DEMO_WORKER_PROFILES.find((w) => w.id === id && w.verificationStatus === "verified") ?? null;
  }
  // Not a UUID: cannot be a real worker, and skips a query that would fail.
  if (!isWorkerUuid(id)) return null;
  return workerProfileCached(id);
}

async function similarWorkersCached(
  id: string,
  categorySlug: string,
  locationSlug: string,
  limit: number,
): Promise<WorkerSummary[]> {
  "use cache";
  cacheLife(WORKERS_CACHE_LIFE);
  cacheTag(CACHE_TAGS.workers);

  const base = { ...searchRpcArgs(DEFAULT_SEARCH, 1, limit), p_exclude_id: id };
  const [sameCategory, sameLocation] = await Promise.all([
    runSearch({ ...base, p_categories: [categorySlug] }),
    // Extra rows: some of these may be in the same category and are skipped.
    runSearch({ ...base, p_location: locationSlug, p_limit: limit * 2 }),
  ]);
  const worker = { id, categorySlug, locationSlug } as WorkerSummary;
  return pickSimilarWorkers(worker, [...sameCategory.items, ...sameLocation.items], limit);
}

/** Workers to suggest on a profile page (same category, then same location). */
export async function getSimilarWorkers(
  worker: WorkerSummary,
  limit = 3,
): Promise<readonly WorkerSummary[]> {
  const demo = demoWorkers();
  if (demo) return pickSimilarWorkers(worker, demo, limit);
  if (worker.isDemo) return [];
  try {
    return await similarWorkersCached(worker.id, worker.categorySlug, worker.locationSlug, limit);
  } catch (error) {
    console.error("Similar workers unavailable:", error);
    return [];
  }
}
