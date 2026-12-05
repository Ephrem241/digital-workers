import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import {
  ADMIN_PAGE_SIZE,
  statsFromJson,
  workerDetailFromRow,
  workerListItemFromRow,
  type AdminCategory,
  type AdminStats,
  type AdminStatusFilter,
  type AdminWorkerDetail,
  type AdminWorkerDetailRow,
  type AdminWorkerListItem,
  type AdminWorkerListRow,
} from "@/lib/admin";
import { pageOffset, toPage, type Page } from "@/lib/account";
import { ROUTES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";

/*
 * Admin dashboard reads. Admin access is checked in three places:
 *   1. proxy.ts sends signed-out visitors to /login,
 *   2. requireAdmin() below, on every admin page and Server Action, and
 *   3. the database: every admin RPC raises 42501 unless is_admin(), and RLS
 *      allows category writes only for admins.
 *
 * Never cache anything from this file: it is per admin and includes phone
 * numbers. Call it only inside a <Suspense> boundary (it reads cookies).
 */

type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;

/**
 * The signed-in admin and a Supabase client acting as them. Signed-out
 * visitors go to log in; signed-in customers go to the home page. Checked
 * with getUser() (confirmed by Supabase Auth), and the role is read from
 * profiles, never from user metadata. Cached for one request only.
 */
export const requireAdmin = cache(async function requireAdmin(
  returnTo: string = ROUTES.admin,
): Promise<{ supabase: Client; userId: string }> {
  const supabase = await createClient();
  if (!supabase) redirect(ROUTES.home);

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect(ROUTES.loginThen(returnTo));

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profile?.role !== "admin") redirect(ROUTES.home);

  return { supabase, userId: data.user.id };
});

export async function getAdminStats(): Promise<AdminStats | null> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_stats");
  if (error) return null;
  return statsFromJson(data);
}

export async function listAdminWorkers(params: {
  page: number;
  search: string;
  categorySlug: string | null;
  status: AdminStatusFilter | null;
}): Promise<Page<AdminWorkerListItem> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminWorkers);
  const { data, error } = await supabase.rpc("admin_list_workers", {
    p_search: params.search || null,
    p_category_slug: params.categorySlug,
    p_status: params.status,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(params.page, ADMIN_PAGE_SIZE),
  });
  if (error) return null;
  return toPage(data as AdminWorkerListRow[] | null, params.page, workerListItemFromRow, ADMIN_PAGE_SIZE);
}

/** One worker for the edit page, with phone number. null if there is none. */
export async function getAdminWorker(id: string): Promise<AdminWorkerDetail | null | "error"> {
  const { supabase } = await requireAdmin(ROUTES.adminWorker(id));
  const { data, error } = await supabase.rpc("admin_get_worker", { p_id: id });
  if (error) return "error";
  const row = (data as AdminWorkerDetailRow[] | null)?.[0];
  return row ? workerDetailFromRow(row) : null;
}

/** All categories, active or not. RLS lets admins read inactive ones. */
export async function listAdminCategories(): Promise<AdminCategory[] | null> {
  const { supabase } = await requireAdmin(ROUTES.adminCategories);
  const { data, error } = await supabase
    .from("categories")
    .select("id, slug, name, sort_order, is_active")
    .order("sort_order")
    .order("name");
  if (error) return null;
  return (data ?? []).map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    sortOrder: c.sort_order,
    isActive: c.is_active,
  }));
}

/** Public URL of a worker photo (the bucket is public). */
export async function workerPhotoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { supabase } = await requireAdmin();
  return supabase.storage.from("worker-photos").getPublicUrl(path).data.publicUrl;
}
