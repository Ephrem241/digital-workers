/**
 * Pure mapping for public worker reads: database rows → the WorkerSummary /
 * WorkerProfile types the pages use, photo keys and paging maths. No Supabase
 * or Next.js imports, so it is unit-tested directly.
 *
 * None of these types has a phone field. Phone numbers live in
 * worker_contacts, which public queries never read.
 */
import type { Availability, VerificationStatus, WorkerProfile, WorkerSummary } from "@/types";
import { isWorkerPhotoKey } from "./media.ts";
import { BROWSE_PAGE_SIZE, type WorkerSearchParams } from "./worker-search.ts";

/** A row from the `search_public_workers` RPC (0016). */
export type PublicWorkerRow = {
  id: string;
  display_name: string;
  profession: string;
  specialization: string | null;
  category_slug: string;
  location: string;
  location_slug: string;
  years_experience: number;
  availability: string;
  verification_status: string;
  unlock_price_santim: number;
  photo_key: string | null;
  total_count: number | string;
};

/** A row from the `public_worker_category_counts` RPC (0008). */
export type CategoryCountRow = {
  category_slug: string;
  worker_count: number | string;
};

/** A row from the public profile select (workers + embedded category slug). */
export type PublicWorkerProfileRow = Omit<PublicWorkerRow, "category_slug" | "total_count"> & {
  bio: string;
  skills: string[] | null;
  languages: string[] | null;
  categories: { slug: string } | null;
};

/** Columns read for a public profile. Matches the column grants in 0002 and 0016. */
export const PUBLIC_PROFILE_COLUMNS =
  "id, display_name, profession, specialization, location, location_slug, years_experience, bio, skills, " +
  "languages, availability, verification_status, unlock_price_santim, photo_key, " +
  "categories!inner(slug)";

const VERIFICATION: readonly VerificationStatus[] = ["pending", "verified", "rejected", "suspended"];
const AVAILABILITY: readonly Availability[] = ["full-time", "part-time", "live-in", "flexible"];

function verificationStatus(value: string): VerificationStatus {
  return (VERIFICATION as readonly string[]).includes(value) ? (value as VerificationStatus) : "pending";
}

function availability(value: string): Availability {
  return (AVAILABILITY as readonly string[]).includes(value) ? (value as Availability) : "flexible";
}

/**
 * The photo to show: the R2 object key (next/image's loader turns it into a
 * URL), only when it is a well formed key of this worker; otherwise none.
 */
export function workerPhotoKey(workerId: string, key: string | null): string | null {
  return isWorkerPhotoKey(workerId, key) ? key : null;
}

export function workerSummaryFromRow(row: PublicWorkerRow): WorkerSummary {
  return {
    id: row.id,
    displayName: row.display_name,
    profession: row.profession,
    specialization: row.specialization ?? null,
    categorySlug: row.category_slug,
    location: row.location,
    locationSlug: row.location_slug,
    yearsExperience: row.years_experience,
    availability: availability(row.availability),
    verificationStatus: verificationStatus(row.verification_status),
    unlockPriceSantim: row.unlock_price_santim,
    photoUrl: workerPhotoKey(row.id, row.photo_key),
    isDemo: false,
  };
}

/** Null when the row has no category (it is then not public). */
export function workerProfileFromRow(row: PublicWorkerProfileRow): WorkerProfile | null {
  if (!row.categories) return null;
  return {
    ...workerSummaryFromRow({ ...row, category_slug: row.categories.slug, total_count: 0 }),
    bio: row.bio,
    skills: row.skills ?? [],
    languages: row.languages ?? [],
  };
}

/** Total matches reported by the RPC (bigint arrives as a number or string). */
export function totalFromRows(rows: readonly Pick<PublicWorkerRow, "total_count">[]): number {
  const total = Number(rows[0]?.total_count ?? 0);
  return Number.isSafeInteger(total) && total > 0 ? total : 0;
}

/** Arguments shared by both RPCs: every filter except categories. */
export function categoryCountArgs(p: WorkerSearchParams): {
  p_query: string;
  p_location: string | null;
  p_verified_only: boolean;
  p_min_experience: number;
  p_availability: string | null;
} {
  return {
    p_query: p.q,
    p_location: p.location,
    // Every public worker is verified (migration 0015).
    p_verified_only: true,
    p_min_experience: p.minExperience,
    p_availability: p.availability,
  };
}

/** Arguments for `search_public_workers` for one page of /browse. */
export function searchRpcArgs(
  p: WorkerSearchParams,
  page: number = p.page,
  pageSize: number = BROWSE_PAGE_SIZE,
): ReturnType<typeof categoryCountArgs> & {
  p_categories: string[] | null;
  p_sort: string;
  p_limit: number;
  p_offset: number;
} {
  return {
    ...categoryCountArgs(p),
    p_categories: p.categories.length > 0 ? [...p.categories] : null,
    p_sort: p.sort,
    p_limit: pageSize,
    p_offset: (Math.max(1, page) - 1) * pageSize,
  };
}

/** Category counts keyed by slug. Bad counts become 0. */
export function countsFromRows(rows: readonly CategoryCountRow[]): Record<string, number> {
  return Object.fromEntries(
    rows.map((r) => {
      const n = Number(r.worker_count);
      return [r.category_slug, Number.isSafeInteger(n) && n > 0 ? n : 0];
    }),
  );
}

/** Last page number for a total (at least 1). */
export function lastPage(total: number, pageSize: number = BROWSE_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}
