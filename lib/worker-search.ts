/**
 * Pure worker-search logic: parsing URL params, filtering, sorting, paging and
 * building /browse links. No Supabase or Next.js imports, so it is unit-tested
 * directly.
 *
 * With Supabase configured, filtering, sorting and paging run in the database
 * (`search_public_workers`, migration 0005). filterAndSortWorkers and paginate
 * are used only for the local demo data when Supabase is not configured.
 */
import type { Availability, WorkerSummary } from "@/types";

export const WORKER_SORTS = ["recommended", "experience", "price-low", "price-high"] as const;
export type WorkerSort = (typeof WORKER_SORTS)[number];

/** Minimum years of experience offered by the filter. 0 means any. */
export const EXPERIENCE_MINIMUMS = [0, 1, 3, 5, 10] as const;
export type ExperienceMinimum = (typeof EXPERIENCE_MINIMUMS)[number];

export const AVAILABILITIES = ["full-time", "part-time", "live-in", "flexible"] as const satisfies readonly Availability[];

export const BROWSE_VIEWS = ["grid", "list"] as const;
export type BrowseView = (typeof BROWSE_VIEWS)[number];

export const BROWSE_PAGE_SIZE = 12;
export const MAX_QUERY_LENGTH = 100;

export type WorkerSearchParams = {
  /** Free text matched against name, profession and category. "" for none. */
  q: string;
  /** Category slugs; empty for all. Known slugs only, no duplicates, in URL order. */
  categories: readonly string[];
  location: string | null;
  verifiedOnly: boolean;
  /** At least this many years of experience. 0 for any. */
  minExperience: ExperienceMinimum;
  availability: Availability | null;
  sort: WorkerSort;
  page: number;
  /** How results are laid out. Display only: it never changes which workers match. */
  view: BrowseView;
};

export const DEFAULT_SEARCH: WorkerSearchParams = {
  q: "",
  categories: [],
  location: null,
  verifiedOnly: false,
  minExperience: 0,
  availability: null,
  sort: "recommended",
  page: 1,
  view: "grid",
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function all(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function oneOf<T extends string | number>(allowed: readonly T[], value: unknown): T | undefined {
  return allowed.find((a) => a === value);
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

  // Repeated ?category=a&category=b: keep known slugs once, in URL order.
  const categories = [...new Set(all(raw.category).filter((c) => known.categories.includes(c)))];
  const location = first(raw.location) ?? "";
  const page = Number(first(raw.page));
  const exp = first(raw.exp);

  return {
    q,
    categories,
    location: known.locations.includes(location) ? location : null,
    verifiedOnly: first(raw.verified) === "1",
    minExperience: (exp !== undefined && /^\d+$/.test(exp) && oneOf(EXPERIENCE_MINIMUMS, Number(exp))) || 0,
    availability: oneOf(AVAILABILITIES, first(raw.availability)) ?? null,
    sort: oneOf(WORKER_SORTS, first(raw.sort)) ?? "recommended",
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
    view: oneOf(BROWSE_VIEWS, first(raw.view)) ?? "grid",
  };
}

/** Number of active filters (not sort, page or view). Each ticked category counts once. */
export function activeFilterCount(p: WorkerSearchParams): number {
  return (
    Number(p.q !== "") +
    p.categories.length +
    Number(p.location !== null) +
    Number(p.verifiedOnly) +
    Number(p.minExperience > 0) +
    Number(p.availability !== null)
  );
}

/** True when any filter (not sort, page or view) narrows the results. */
export function hasActiveFilters(p: WorkerSearchParams): boolean {
  return activeFilterCount(p) > 0;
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

/** Every filter except the category one (shared by the results and the facet counts). */
function matchesOtherFilters(
  w: WorkerSummary,
  p: WorkerSearchParams,
  categoryNames: Readonly<Record<string, string>>,
): boolean {
  return (
    w.verificationStatus !== "rejected" &&
    w.verificationStatus !== "suspended" &&
    (p.location === null || w.locationSlug === p.location) &&
    (!p.verifiedOnly || w.verificationStatus === "verified") &&
    w.yearsExperience >= p.minExperience &&
    (p.availability === null || w.availability === p.availability) &&
    matchesQuery(w, p.q, categoryNames[w.categorySlug])
  );
}

/**
 * Filter and sort workers. Only verified workers are public-facing as
 * "verified"; rejected and suspended workers are never listed.
 * Same rules as `search_public_workers` (migration 0008).
 */
export function filterAndSortWorkers(
  workers: readonly WorkerSummary[],
  p: WorkerSearchParams,
  categoryNames: Readonly<Record<string, string>> = {},
): WorkerSummary[] {
  return workers
    .filter(
      (w) =>
        (p.categories.length === 0 || p.categories.includes(w.categorySlug)) &&
        matchesOtherFilters(w, p, categoryNames),
    )
    .sort(compare[p.sort]);
}

/**
 * Facet counts: for each category, how many workers match every filter
 * except the category filter. Every given category is present, 0 included.
 * Same rules as `public_worker_category_counts` (migration 0008).
 */
export function countByCategory(
  workers: readonly WorkerSummary[],
  p: WorkerSearchParams,
  categoryNames: Readonly<Record<string, string>> = {},
): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(Object.keys(categoryNames).map((slug) => [slug, 0]));
  for (const w of workers) {
    if (w.categorySlug in counts && matchesOtherFilters(w, p, categoryNames)) counts[w.categorySlug] += 1;
  }
  return counts;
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

/** First and last result number on a page, for "Showing 1–12 of 40". 0–0 when empty. */
export function resultRange(
  page: Pick<Page<unknown>, "page" | "total">,
  pageSize = BROWSE_PAGE_SIZE,
): { from: number; to: number } {
  if (page.total === 0) return { from: 0, to: 0 };
  const from = (page.page - 1) * pageSize + 1;
  return { from, to: Math.min(page.total, from + pageSize - 1) };
}

/**
 * Build a /browse URL for the given params, leaving out defaults so links
 * stay short. Changing a filter or the sort resets to page 1; changing only
 * the page or the view keeps it.
 */
export function browseHref(
  base: WorkerSearchParams,
  overrides: Partial<WorkerSearchParams> = {},
  path = "/browse",
): string {
  const resetsPage = Object.keys(overrides).some((k) => k !== "page" && k !== "view");
  const p: WorkerSearchParams = {
    ...base,
    ...(resetsPage ? { page: 1 } : {}),
    ...overrides,
  };
  const qs = new URLSearchParams();
  if (p.q) qs.set("q", p.q);
  for (const c of p.categories) qs.append("category", c);
  if (p.location) qs.set("location", p.location);
  if (p.verifiedOnly) qs.set("verified", "1");
  if (p.minExperience > 0) qs.set("exp", String(p.minExperience));
  if (p.availability) qs.set("availability", p.availability);
  if (p.sort !== DEFAULT_SEARCH.sort) qs.set("sort", p.sort);
  if (p.page > 1) qs.set("page", String(p.page));
  if (p.view !== DEFAULT_SEARCH.view) qs.set("view", p.view);
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}
