/**
 * Pure worker-search logic: parsing URL params, filtering, sorting, paging and
 * building /browse links. No Supabase or Next.js imports, so it is unit-tested
 * directly.
 *
 * With Supabase configured, filtering, sorting and paging run in the database
 * (`search_public_workers`, migration 0005). filterAndSortWorkers and paginate
 * are used only for the local demo data when Supabase is not configured.
 */
import type { WorkerSummary } from "@/types";

export const WORKER_SORTS = ["recommended", "experience", "price-low", "price-high"] as const;
export type WorkerSort = (typeof WORKER_SORTS)[number];

export const BROWSE_PAGE_SIZE = 12;
export const MAX_QUERY_LENGTH = 100;

export type WorkerSearchParams = {
  /** Free text matched against name, profession and category. "" for none. */
  q: string;
  category: string | null;
  location: string | null;
  verifiedOnly: boolean;
  sort: WorkerSort;
  page: number;
};

export const DEFAULT_SEARCH: WorkerSearchParams = {
  q: "",
  category: null,
  location: null,
  verifiedOnly: false,
  sort: "recommended",
  page: 1,
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Turn raw URL params into validated search params. Unknown categories,
 * locations and sorts are ignored rather than trusted.
 */
export function parseWorkerSearchParams(
  raw: RawSearchParams,
  known: { categories: readonly string[]; locations: readonly string[] },
): WorkerSearchParams {
  const q = (first(raw.q) ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_QUERY_LENGTH);

  const category = first(raw.category) ?? "";
  const location = first(raw.location) ?? "";
  const sort = first(raw.sort) ?? "";
  const page = Number(first(raw.page));

  return {
    q,
    category: known.categories.includes(category) ? category : null,
    location: known.locations.includes(location) ? location : null,
    verifiedOnly: first(raw.verified) === "1",
    sort: (WORKER_SORTS as readonly string[]).includes(sort) ? (sort as WorkerSort) : "recommended",
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
  };
}

/** True when any filter (not sort or page) narrows the results. */
export function hasActiveFilters(p: WorkerSearchParams): boolean {
  return p.q !== "" || p.category !== null || p.location !== null || p.verifiedOnly;
}

function matchesQuery(w: WorkerSummary, q: string, categoryName: string | undefined): boolean {
  if (q === "") return true;
  const haystack = [w.displayName, w.profession, categoryName ?? ""].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(" ")
    .every((term) => haystack.includes(term));
}

const compare: Record<WorkerSort, (a: WorkerSummary, b: WorkerSummary) => number> = {
  // Verified first, then more experience. Ties keep their original order.
  recommended: (a, b) =>
    Number(b.verificationStatus === "verified") - Number(a.verificationStatus === "verified") ||
    b.yearsExperience - a.yearsExperience,
  experience: (a, b) => b.yearsExperience - a.yearsExperience,
  "price-low": (a, b) => a.unlockPriceSantim - b.unlockPriceSantim,
  "price-high": (a, b) => b.unlockPriceSantim - a.unlockPriceSantim,
};

/**
 * Filter and sort workers. Only verified workers are public-facing as
 * "verified"; rejected and suspended workers are never listed.
 */
export function filterAndSortWorkers(
  workers: readonly WorkerSummary[],
  p: WorkerSearchParams,
  categoryNames: Readonly<Record<string, string>> = {},
): WorkerSummary[] {
  return workers
    .filter(
      (w) =>
        w.verificationStatus !== "rejected" &&
        w.verificationStatus !== "suspended" &&
        (p.category === null || w.categorySlug === p.category) &&
        (p.location === null || w.locationSlug === p.location) &&
        (!p.verifiedOnly || w.verificationStatus === "verified") &&
        matchesQuery(w, p.q, categoryNames[w.categorySlug]),
    )
    .sort(compare[p.sort]);
}

export type Page<T> = {
  items: T[];
  total: number;
  /** Clamped to the last page when the requested page is past the end. */
  page: number;
  totalPages: number;
};

export function paginate<T>(items: readonly T[], page: number, pageSize = BROWSE_PAGE_SIZE): Page<T> {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page: current,
    totalPages,
  };
}

/**
 * Build a /browse URL for the given params, leaving out defaults so links
 * stay short. Changing a filter resets to page 1 unless a page is given.
 */
export function browseHref(
  base: WorkerSearchParams,
  overrides: Partial<WorkerSearchParams> = {},
  path = "/browse",
): string {
  const resetsPage = Object.keys(overrides).some((k) => k !== "page");
  const p: WorkerSearchParams = {
    ...base,
    ...(resetsPage ? { page: 1 } : {}),
    ...overrides,
  };
  const qs = new URLSearchParams();
  if (p.q) qs.set("q", p.q);
  if (p.category) qs.set("category", p.category);
  if (p.location) qs.set("location", p.location);
  if (p.verifiedOnly) qs.set("verified", "1");
  if (p.sort !== DEFAULT_SEARCH.sort) qs.set("sort", p.sort);
  if (p.page > 1) qs.set("page", String(p.page));
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}
