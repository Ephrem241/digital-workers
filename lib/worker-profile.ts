/**
 * Pure helpers for worker profile pages. No Supabase or Next.js imports, so
 * they can be unit-tested.
 */
import type { WorkerSummary } from "@/types";

/**
 * Other workers to suggest on a profile: same category first, then the same
 * location, never the worker itself. Keeps the input order within each group.
 */
export function pickSimilarWorkers<T extends WorkerSummary>(
  worker: WorkerSummary,
  candidates: readonly T[],
  limit = 3,
): T[] {
  if (limit <= 0) return [];
  const others = candidates.filter((c) => c.id !== worker.id);
  const sameCategory = others.filter((c) => c.categorySlug === worker.categorySlug);
  const sameLocation = others.filter(
    (c) => c.categorySlug !== worker.categorySlug && c.locationSlug === worker.locationSlug,
  );
  return [...sameCategory, ...sameLocation].slice(0, limit);
}

/** First word of a display name ("Mekdes T." → "Mekdes"). */
export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] ?? displayName;
}

/** Up to two initials for an avatar ("Mekdes T." → "MT"). */
export function initials(displayName: string): string {
  return displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** The first paragraph of a bio, for the short intro under the name. */
export function firstParagraph(bio: string): string {
  return bio.trim().split(/\n\s*\n/)[0]?.trim() ?? "";
}

/** A bio split into its paragraphs (blank lines separate them). */
export function paragraphs(bio: string): string[] {
  return bio
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Share links for a public profile. Only the page address and a short text
 * go in them, never anything private.
 */
export function shareLinks(url: string, text: string): { whatsapp: string; telegram: string } {
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
  };
}

/** The page address to share: no hash or query (filters, #contact). */
export function shareableUrl(href: string): string {
  const u = new URL(href);
  return `${u.origin}${u.pathname}`;
}
