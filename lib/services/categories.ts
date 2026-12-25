import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/constants";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createPublicClient } from "@/lib/supabase/public";
import type { Category } from "@/types";

/*
 * Categories live in the database and admins manage them. Public pages read
 * the active ones with the session-less client (RLS hides inactive ones).
 *
 * Caching: up to 5 minutes stale; 0 s after an admin edit, because every
 * category write calls updateTag(CACHE_TAGS.categories).
 */

/**
 * The initial seed (same as migration 0002). Used only when Supabase is not
 * configured, so the site still runs locally without a database.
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

async function categoriesCached(): Promise<Category[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 86400 });
  cacheTag(CACHE_TAGS.categories);

  const supabase = createPublicClient();
  if (!supabase) return [...INITIAL_CATEGORIES];
  const { data, error } = await supabase
    .from("categories")
    .select("slug, name, icon_key")
    .order("sort_order")
    .order("name");
  // Throw rather than return: an error must not be cached.
  if (error) throw new Error(`Categories read failed (${error.code ?? "unknown"})`);
  return (data ?? []).map((c) => ({
    slug: c.slug as string,
    name: c.name as string,
    iconKey: (c.icon_key as string | null) ?? null,
  }));
}

/** All active categories, in display order. Throws if the database fails. */
export async function getCategories(): Promise<readonly Category[]> {
  if (!getSupabaseConfig()) return INITIAL_CATEGORIES;
  return categoriesCached();
}

/**
 * Categories for the landing page. If the database cannot be reached the
 * category sections are hidden and the rest of the page still loads.
 */
export async function getPopularCategories(): Promise<readonly Category[]> {
  try {
    return await getCategories();
  } catch (error) {
    console.error("Categories unavailable:", error);
    return [];
  }
}
