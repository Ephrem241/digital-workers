import type { Category } from "@/types";

/**
 * Initial category seed from the project brief. Categories will live in the
 * database (admins manage them); this function becomes a cached Supabase
 * query then, and its callers do not change.
 */
const INITIAL_CATEGORIES: readonly Category[] = [
  { slug: "nannies", name: "Nannies" },
  { slug: "drivers", name: "Drivers" },
  { slug: "delivery-workers", name: "Delivery Workers" },
  { slug: "houseworkers", name: "Houseworkers" },
  { slug: "chefs", name: "Chefs" },
  { slug: "tutors", name: "Tutors" },
  { slug: "caregivers", name: "Caregivers" },
  { slug: "other-professionals", name: "Other Professionals" },
];

/** All categories, in display order. */
export async function getCategories(): Promise<readonly Category[]> {
  return INITIAL_CATEGORIES;
}

export async function getPopularCategories(): Promise<readonly Category[]> {
  return getCategories();
}
