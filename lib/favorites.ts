/**
 * Pure helpers for /account/favorites (spec 0008): reading the search, sort,
 * page and comparison from the URL, and building links that keep them. No
 * Supabase or Next.js imports, so this file can be unit-tested directly.
 *
 * The selection holds public worker ids only. Which of them the customer may
 * see is decided in Postgres (list_my_saved_workers, migration 0012), which
 * also refuses more than three.
 */

import { pageFromParam } from "./account.ts";
import { isWorkerUuid } from "./contact-unlock.ts";
import { MAX_QUERY_LENGTH } from "./worker-search.ts";

/** Most workers in one comparison. The database enforces the same limit. */
export const MAX_COMPARE = 3;
/** Fewest workers that make a comparison. */
export const MIN_COMPARE = 2;

export const FAVORITE_SORTS = ["recent", "name", "experience", "price-low", "price-high"] as const;
export type FavoriteSort = (typeof FAVORITE_SORTS)[number];

export type FavoritesParams = {
  /** Free text matched against name, profession and category. "" for none. */
  q: string;
  sort: FavoriteSort;
  page: number;
  /** Ids picked for comparison, in the order they were picked. */
  compare: readonly string[];
  /** True once the customer pressed Compare Now. */
  show: boolean;
};

type RawParams = Readonly<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Valid worker ids only, no duplicates, at most three. */
export function compareIdsFromParam(raw: string | string[] | undefined): string[] {
  const ids = first(raw).slice(0, 400).toLowerCase().split(",").filter(isWorkerUuid);
  return [...new Set(ids)].slice(0, MAX_COMPARE);
}

export function parseFavoritesParams(raw: RawParams): FavoritesParams {
  const sort = first(raw.sort);
  return {
    q: first(raw.q).trim().replace(/\s+/g, " ").slice(0, MAX_QUERY_LENGTH),
    sort: (FAVORITE_SORTS as readonly string[]).includes(sort) ? (sort as FavoriteSort) : "recent",
    page: pageFromParam(raw.page),
    compare: compareIdsFromParam(raw.compare),
    show: first(raw.show) === "1",
  };
}

/** A link to the favorites page. Defaults are left out; commas stay readable. */
export function favoritesHref(path: string, params: FavoritesParams): string {
  const parts: string[] = [];
  if (params.q) parts.push(`q=${encodeURIComponent(params.q)}`);
  if (params.sort !== "recent") parts.push(`sort=${params.sort}`);
  if (params.page > 1) parts.push(`page=${params.page}`);
  if (params.compare.length > 0) parts.push(`compare=${params.compare.join(",")}`);
  if (params.show && params.compare.length >= MIN_COMPARE) parts.push("show=1");
  return parts.length > 0 ? `${path}?${parts.join("&")}` : path;
}

/** Add an id, or take it out when it is there. A fourth id changes nothing. */
export function toggleCompare(selected: readonly string[], id: string): string[] {
  if (selected.includes(id)) return selected.filter((s) => s !== id);
  return selected.length >= MAX_COMPARE ? [...selected] : [...selected, id];
}

/** Put workers in the order they were picked; ids that were not returned are skipped. */
export function inPickedOrder<T extends { workerId: string }>(ids: readonly string[], workers: readonly T[]): T[] {
  return ids.flatMap((id) => workers.find((w) => w.workerId === id) ?? []);
}
