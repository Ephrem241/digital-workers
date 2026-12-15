/**
 * Pure helpers for the landing page. No Supabase or Next.js imports, so they
 * are unit-tested directly.
 */
import { HOME_TEXT } from "./constants.ts";

/**
 * Trust indicators under the hero search. Every item is true: the first is
 * the real number of verified public workers when there are any; otherwise
 * only factual statements about how the platform works. Never an invented
 * number. `short` gives the same statements in fewer words, for phones.
 */
export function heroTrustItems(verifiedCount: number | null, { short = false } = {}): readonly string[] {
  const t = HOME_TEXT.hero;
  const items = short ? t.trustShort : t.trust;
  if (verifiedCount === null || !Number.isSafeInteger(verifiedCount) || verifiedCount <= 0) {
    return items;
  }
  const count = short ? t.verifiedCountShort(verifiedCount) : t.verifiedCount(verifiedCount);
  return [count, ...items.slice(1)];
}

/**
 * Cache lifetime for the landing page's worker reads (featured workers and
 * the verified count). They are awaited at the top of `/`, outside any
 * Suspense boundary, so they must be part of the route's App Shell: Next.js
 * leaves out of the shell any "use cache" entry whose `stale` is under
 * 5 minutes and reports it as URL data (instant-shell-url-data).
 *
 * - `stale` 300 s: how long a browser may reuse it (the shell minimum).
 * - `revalidate` 60 s: the server refreshes it at most a minute late.
 * - 0 s after an admin edit: every admin worker write calls updateTag.
 */
export const HOME_WORKERS_CACHE_LIFE = { stale: 300, revalidate: 60, expire: 3600 } as const;

/** Shortest `stale` (seconds) that keeps a "use cache" entry in the App Shell. */
export const APP_SHELL_MIN_STALE = 300;

/** A whole star rating from 1 to 5, or null if the value is not one. */
export function starRating(value: number | null): number | null {
  if (value === null || !Number.isInteger(value) || value < 1 || value > 5) return null;
  return value;
}
