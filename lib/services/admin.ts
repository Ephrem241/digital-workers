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
import {
  customerDetailFromRow,
  customerListItemFromRow,
  customerPaymentFromRow,
  type AdminCustomerDetail,
  type AdminCustomerDetailRow,
  type AdminCustomerListItem,
  type AdminCustomerListRow,
  type AdminCustomerPayment,
  type AdminCustomerPaymentRow,
  type CustomerStatusFilter,
} from "@/lib/admin-customers";
import {
  paymentDetailFromRow,
  paymentListItemFromRow,
  type AdminPaymentDetail,
  type AdminPaymentDetailRow,
  type AdminPaymentListItem,
  type AdminPaymentListRow,
  type PaymentIssueRow,
} from "@/lib/admin-payments";
import type { PaymentStatus } from "@/lib/account";
import { ROUTES } from "@/lib/constants";
import { getSignedInUserId } from "@/lib/services/auth";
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
 * visitors go to log in; signed-in customers go to the home page. The user
 * comes from the verified Clerk session and the role from `is_admin()` in
 * Postgres (profiles.role), never from Clerk metadata. Cached for one
 * request only.
 */
export const requireAdmin = cache(async function requireAdmin(
  returnTo: string = ROUTES.admin,
): Promise<{ supabase: Client; userId: string }> {
  const userId = await getSignedInUserId();
  if (!userId) redirect(ROUTES.loginThen(returnTo));

  const supabase = await createClient();
  if (!supabase) redirect(ROUTES.home);

  const { data: isAdmin, error } = await supabase.rpc("is_admin");
  if (error || isAdmin !== true) redirect(ROUTES.home);

  return { supabase, userId };
});

export type FailedJob = {
  id: number;
  kind: string;
  subject: string | null;
  attempts: number;
  lastError: string | null;
  updatedAt: string;
};

/** Outbox jobs that gave up (spec 0004). Empty when there are none or on error. */
export async function listFailedJobs(): Promise<FailedJob[]> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_list_failed_jobs");
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map((r) => ({
    id: Number(r.id),
    kind: String(r.kind ?? ""),
    subject: typeof r.subject === "string" ? r.subject : null,
    attempts: Number(r.attempts ?? 0),
    lastError: typeof r.last_error === "string" ? r.last_error : null,
    updatedAt: String(r.updated_at ?? ""),
  }));
}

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

/* ------------------------------------------------------------------------- */
/* Customers                                                                 */
/* ------------------------------------------------------------------------- */

export async function listAdminCustomers(params: {
  page: number;
  search: string;
  status: CustomerStatusFilter | null;
}): Promise<Page<AdminCustomerListItem> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminCustomers);
  const { data, error } = await supabase.rpc("admin_list_customers", {
    p_search: params.search || null,
    p_status: params.status,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(params.page, ADMIN_PAGE_SIZE),
  });
  if (error) return null;
  return toPage(data as AdminCustomerListRow[] | null, params.page, customerListItemFromRow, ADMIN_PAGE_SIZE);
}

/** One customer account with totals. null if there is none (or it is an admin). */
export async function getAdminCustomer(id: string): Promise<AdminCustomerDetail | null | "error"> {
  const { supabase } = await requireAdmin(ROUTES.adminCustomer(id));
  const { data, error } = await supabase.rpc("admin_get_customer", { p_id: id });
  if (error) return "error";
  const row = (data as AdminCustomerDetailRow[] | null)?.[0];
  return row ? customerDetailFromRow(row) : null;
}

/** One page of a customer's payments, newest first. No phone numbers. */
export async function listAdminCustomerPayments(
  customerId: string,
  page: number,
): Promise<Page<AdminCustomerPayment> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminCustomer(customerId));
  const { data, error } = await supabase.rpc("admin_list_customer_payments", {
    p_customer_id: customerId,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(page, ADMIN_PAGE_SIZE),
  });
  if (error) return null;
  return toPage(data as AdminCustomerPaymentRow[] | null, page, customerPaymentFromRow, ADMIN_PAGE_SIZE);
}

/* ------------------------------------------------------------------------- */
/* Payments and refunds                                                      */
/* ------------------------------------------------------------------------- */

/** One page of all payments, newest first. No phone numbers. */
export async function listAdminPayments(params: {
  page: number;
  search: string;
  status: PaymentStatus | null;
}): Promise<Page<AdminPaymentListItem> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminPayments);
  const { data, error } = await supabase.rpc("admin_list_payments", {
    p_search: params.search || null,
    p_status: params.status,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(params.page, ADMIN_PAGE_SIZE),
  });
  if (error) return null;
  const rows = (data ?? []) as AdminPaymentListRow[];
  if (rows.length === 0) return toPage(rows, params.page, (row) => paymentListItemFromRow(row), ADMIN_PAGE_SIZE);

  // Payments on this page that need an admin. A failed read fails the page:
  // a missing "Needs review" would look like everything is fine.
  const review = await supabase
    .from("payments")
    .select("id, issue, received_santim")
    .in("id", rows.map((r) => r.payment_id))
    .not("issue", "is", null)
    .neq("status", "refunded");
  if (review.error) return null;
  const issues = new Map((review.data as PaymentIssueRow[]).map((r) => [r.id, r.issue]));
  return toPage(
    rows,
    params.page,
    (row) => paymentListItemFromRow(row, issues.get(row.payment_id) ?? null),
    ADMIN_PAGE_SIZE,
  );
}

/** One payment with its customer, worker, purchase and refund. null if there is none. */
export async function getAdminPayment(id: string): Promise<AdminPaymentDetail | null | "error"> {
  const { supabase } = await requireAdmin(ROUTES.adminPayment(id));
  const { data, error } = await supabase.rpc("admin_get_payment", { p_id: id });
  if (error) return "error";
  const row = (data as AdminPaymentDetailRow[] | null)?.[0];
  if (!row) return null;
  const review = await supabase
    .from("payments")
    .select("id, issue, received_santim")
    .eq("id", id)
    .maybeSingle<PaymentIssueRow>();
  if (review.error) return "error";
  return paymentDetailFromRow(row, review.data) ?? "error";
}
