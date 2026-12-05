/**
 * Pure mapping for public worker reads: database rows → the WorkerSummary /
 * WorkerProfile types the pages use, photo URLs and paging maths. No Supabase
 * or Next.js imports, so it is unit-tested directly.
 *
 * None of these types has a phone field. Phone numbers live in
 * worker_contacts, which public queries never read.
 */
import type { Availability, VerificationStatus, WorkerProfile, WorkerSummary } from "@/types";
import { BROWSE_PAGE_SIZE, type WorkerSearchParams } from "./worker-search.ts";

/** Public Storage bucket holding worker photos (see 0004). */
export const WORKER_PHOTO_BUCKET = "worker-photos";

/** A row from the `search_public_workers` RPC (0005). */
export type PublicWorkerRow = {
  id: string;
  display_name: string;
  profession: string;
  category_slug: string;
  location: string;
  location_slug: string;
  years_experience: number;
  verification_status: string;
  unlock_price_santim: number;
  photo_path: string | null;
  total_count: number | string;
};

/** A row from the public profile select (workers + embedded category slug). */
export type PublicWorkerProfileRow = Omit<PublicWorkerRow, "category_slug" | "total_count"> & {
  bio: string;
  skills: string[] | null;
  languages: string[] | null;
  availability: string;
  categories: { slug: string } | null;
};

/** Columns read for a public profile. Matches the column grants in 0002. */
export const PUBLIC_PROFILE_COLUMNS =
  "id, display_name, profession, location, location_slug, years_experience, bio, skills, " +
  "languages, availability, verification_status, unlock_price_santim, photo_path, " +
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
 * Public URL of a photo in the public worker-photos bucket, or null. Built
 * from the project URL so no Supabase client is needed. Each path segment is
 * encoded; a path that tries to leave the bucket ("..") is rejected.
 */
export function workerPhotoPublicUrl(supabaseUrl: string, path: string | null): string | null {
  if (!path) return null;
  const segments = path.split("/");
  if (segments.some((s) => s === "" || s === "." || s === "..")) return null;
  const base = supabaseUrl.replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${WORKER_PHOTO_BUCKET}/${segments.map(encodeURIComponent).join("/")}`;
}

export function workerSummaryFromRow(row: PublicWorkerRow, supabaseUrl: string): WorkerSummary {
  return {
    id: row.id,
    displayName: row.display_name,
    profession: row.profession,
    categorySlug: row.category_slug,
    location: row.location,
    locationSlug: row.location_slug,
    yearsExperience: row.years_experience,
    verificationStatus: verificationStatus(row.verification_status),
    unlockPriceSantim: row.unlock_price_santim,
    photoUrl: workerPhotoPublicUrl(supabaseUrl, row.photo_path),
    isDemo: false,
  };
}

/** Null when the row has no category (it is then not public). */
export function workerProfileFromRow(row: PublicWorkerProfileRow, supabaseUrl: string): WorkerProfile | null {
  if (!row.categories) return null;
  return {
    ...workerSummaryFromRow({ ...row, category_slug: row.categories.slug, total_count: 0 }, supabaseUrl),
    bio: row.bio,
    skills: row.skills ?? [],
    languages: row.languages ?? [],
    availability: availability(row.availability),
  };
}

/** Total matches reported by the RPC (bigint arrives as a number or string). */
export function totalFromRows(rows: readonly Pick<PublicWorkerRow, "total_count">[]): number {
  const total = Number(rows[0]?.total_count ?? 0);
  return Number.isSafeInteger(total) && total > 0 ? total : 0;
}

/** Arguments for `search_public_workers` for one page of /browse. */
export function searchRpcArgs(
  p: WorkerSearchParams,
  page: number = p.page,
  pageSize: number = BROWSE_PAGE_SIZE,
): {
  p_query: string;
  p_category: string | null;
  p_location: string | null;
  p_verified_only: boolean;
  p_sort: string;
  p_limit: number;
  p_offset: number;
} {
  return {
    p_query: p.q,
    p_category: p.category,
    p_location: p.location,
    p_verified_only: p.verifiedOnly,
    p_sort: p.sort,
    p_limit: pageSize,
    p_offset: (Math.max(1, page) - 1) * pageSize,
  };
}

/** Last page number for a total (at least 1). */
export function lastPage(total: number, pageSize: number = BROWSE_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}
