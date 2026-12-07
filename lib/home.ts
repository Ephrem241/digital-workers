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

/** A whole star rating from 1 to 5, or null if the value is not one. */
export function starRating(value: number | null): number | null {
  if (value === null || !Number.isInteger(value) || value < 1 || value > 5) return null;
  return value;
}
