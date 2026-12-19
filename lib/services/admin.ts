import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import {
  ADMIN_PAGE_SIZE,
  workerDetailFromRow,
  workerListItemFromRow,
  type AdminCategory,
  type AdminWorkerDetail,
  type AdminWorkerDetailRow,
  type AdminWorkerListItem,
  type AdminWorkerListRow,
} from "@/lib/admin";
import { pageOffset, toPage, type Page } from "@/lib/account";
import { accessFromRow, can, type AdminAccess, type AdminAccessRow, type AdminPermission } from "@/lib/admin-access";
import {
  activityFromRow,
  AUDIT_PAGE_SIZE,
  type ActivityEvent,
  type ActivityRow,
  type AuditFilters,
} from "@/lib/admin-activity";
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
  workerCountsFromRow,
  workerHistoryFromRow,
  type AdminWorkerFilters,
  type WorkerCounts,
  type WorkerHistoryEntry,
  type WorkerHistoryRow,
  type WorkerLocation,
} from "@/lib/admin-workers";
import { dashboardFromJson, type AdminDashboard, type Period } from "@/lib/admin-dashboard";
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
 *   3. the database: every admin RPC raises 42501 without the permission it
 *      needs (has_admin_permission, spec 0010), and RLS does the same for
 *      direct table access.
 *
 * Never cache anything from this file: it is per admin and includes phone
 * numbers. Call it only inside a <Suspense> boundary (it reads cookies).
 */

type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;

type Session =
  | { kind: "signed-out" }
  | { kind: "not-admin" }
  | { kind: "admin"; supabase: Client; userId: string; access: AdminAccess };

/**
 * Who is asking. The user comes from the verified Clerk session; the role and
 * its permissions come from Postgres (profiles.role through
 * get_my_admin_access), never from Clerk metadata. Cached for one request only.
 */
const readSession = cache(async function readSession(): Promise<Session> {
  const userId = await getSignedInUserId();
  if (!userId) return { kind: "signed-out" };
  const supabase = await createClient();
  if (!supabase) return { kind: "not-admin" };
  const { data, error } = await supabase.rpc("get_my_admin_access");
  const access = error ? null : accessFromRow((data as AdminAccessRow[] | null)?.[0]);
  return access ? { kind: "admin", supabase, userId, access } : { kind: "not-admin" };
});

/**
 * The signed-in admin and a Supabase client acting as them. Signed-out
 * visitors go to log in, customers to the home page, and an admin whose role
 * lacks `permission` to the "no access" page. Pass null only where every
 * admin role is welcome.
 */
export async function requireAdmin(
  returnTo: string,
  permission: AdminPermission | null,
): Promise<{ supabase: Client; userId: string; access: AdminAccess }> {
  const session = await readSession();
  if (session.kind === "signed-out") redirect(ROUTES.loginThen(returnTo));
  if (session.kind === "not-admin") redirect(ROUTES.home);
  if (permission !== null && !can(session.access, permission)) redirect(ROUTES.adminNoAccess);
  return session;
}

/** For the admin frame (menu, name, role). null for anyone else; the page itself redirects them. */
export async function getAdminAccess(): Promise<AdminAccess | null> {
  const session = await readSession();
  return session.kind === "admin" ? session.access : null;
}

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
  const { supabase } = await requireAdmin(ROUTES.admin, "workers");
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

/** Every figure on the dashboard. Sections the role may not see are null. */
export async function getAdminDashboard(period: Period): Promise<AdminDashboard | null> {
  const { supabase } = await requireAdmin(ROUTES.admin, null);
  const { data, error } = await supabase.rpc("admin_dashboard", {
    p_from: period.from,
    p_to: period.to,
    p_bucket: period.view,
  });
  return error ? null : dashboardFromJson(data);
}

/** One page of the audit log, newest first, limited by the database to the caller's areas. */
export async function listAdminActivity(
  filters: AuditFilters,
  page = 1,
  pageSize: number = AUDIT_PAGE_SIZE,
): Promise<Page<ActivityEvent> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminAuditLog, null);
  const { data, error } = await supabase.rpc("admin_list_activity", {
    p_area: filters.area,
    p_from: filters.from,
    p_to: filters.to,
    p_limit: pageSize,
    p_offset: pageOffset(page, pageSize),
  });
  if (error) return null;
  return toPage(data as ActivityRow[] | null, page, activityFromRow, pageSize);
}

/** One page of workers. Searching, filtering, sorting and paging run in the database. */
export async function listAdminWorkers(filters: AdminWorkerFilters): Promise<Page<AdminWorkerListItem> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminWorkers, "workers");
  const { data, error } = await supabase.rpc("admin_list_workers", {
    p_search: filters.search || null,
    p_category_slug: filters.categorySlug,
    p_location_slug: filters.locationSlug,
    p_status: filters.status,
    p_sort: filters.sort,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(filters.page, ADMIN_PAGE_SIZE),
  });
  if (error) return null;
  return toPage(data as AdminWorkerListRow[] | null, filters.page, workerListItemFromRow, ADMIN_PAGE_SIZE);
}

/** Totals for the cards and tabs. They ignore the filters. */
export async function getAdminWorkerCounts(): Promise<WorkerCounts | null> {
  const { supabase } = await requireAdmin(ROUTES.adminWorkers, "workers");
  const { data, error } = await supabase.rpc("admin_worker_counts");
  const row = (data as Record<keyof WorkerCounts, unknown>[] | null)?.[0];
  return error || !row ? null : workerCountsFromRow(row);
}

/** Cities at least one worker has, for the location filter. */
export async function listAdminWorkerLocations(): Promise<WorkerLocation[] | null> {
  const { supabase } = await requireAdmin(ROUTES.adminWorkers, "workers");
  const { data, error } = await supabase.rpc("admin_worker_locations");
  return error ? null : ((data ?? []) as WorkerLocation[]);
}

/** The newest 50 verification decisions on one worker. null when they could not be read. */
export async function listWorkerHistory(id: string): Promise<WorkerHistoryEntry[] | null> {
  const { supabase } = await requireAdmin(ROUTES.adminWorker(id), "workers");
  const { data, error } = await supabase.rpc("admin_list_worker_history", { p_id: id });
  return error ? null : ((data ?? []) as WorkerHistoryRow[]).map(workerHistoryFromRow);
}

/** One worker, with the phone number and private details. null if there is none. */
export async function getAdminWorker(id: string): Promise<AdminWorkerDetail | null | "error"> {
  const { supabase } = await requireAdmin(ROUTES.adminWorker(id), "workers");
  const { data, error } = await supabase.rpc("admin_get_worker", { p_id: id });
  if (error) return "error";
  const row = (data as AdminWorkerDetailRow[] | null)?.[0];
  return row ? workerDetailFromRow(row) : null;
}

/** All categories, active or not. RLS lets admins read inactive ones. */
export async function listAdminCategories(): Promise<AdminCategory[] | null> {
  const { supabase } = await requireAdmin(ROUTES.adminCategories, "workers");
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
  const { supabase } = await requireAdmin(ROUTES.adminCustomers, "customers");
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
  const { supabase } = await requireAdmin(ROUTES.adminCustomer(id), "customers");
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
  const { supabase } = await requireAdmin(ROUTES.adminCustomer(customerId), "finance");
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
  const { supabase } = await requireAdmin(ROUTES.adminPayments, "finance");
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
  const { supabase } = await requireAdmin(ROUTES.adminPayment(id), "finance");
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
