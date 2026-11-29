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
