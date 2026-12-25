import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { after } from "next/server";
import {
  ADMIN_PAGE_SIZE,
  adminErrorKind,
  workerDetailFromRow,
  workerListItemFromRow,
  type AdminCategory,
  type AdminErrorKind,
  type AdminWorkerDetail,
  type AdminWorkerDetailRow,
  type AdminWorkerListItem,
  type AdminWorkerListRow,
} from "@/lib/admin";
import { pageOffset, toPage, type Page } from "@/lib/account";
import { accessFromRow, can, type AdminAccess, type AdminAccessRow, type AdminPermission } from "@/lib/admin-access";
import {
  activityFromRow,
  type ActivityEvent,
  type ActivityRow,
  type AuditArea,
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
import { failureArgs } from "@/lib/audit-actions";
import { dashboardFromJson, type AdminDashboard, type Period } from "@/lib/admin-dashboard";
import {
  exportCells,
  paymentAnalyticsFromJson,
  paymentDetailFromRow,
  paymentHistoryFromJson,
  paymentListItemFromRow,
  paymentProvidersFromRows,
  type AdminPaymentDetail,
  type AdminPaymentDetailRow,
  type AdminPaymentListItem,
  type AdminPaymentListRow,
  type PaymentAnalytics,
  type PaymentFilters,
  type PaymentHistory,
  type PaymentProvider,
} from "@/lib/admin-payments";
import {
  filterOptionsFromJson,
  paymentLinesFromRows,
  reportExportFromRow,
  reportFromJson,
  workerLinesFromRows,
  type PaymentLine,
  type Report,
  type ReportExport,
  type ReportFilterOptions,
  type ReportFilters,
  type ReportFormat,
  type WorkerLine,
} from "@/lib/admin-reports";
import { ROUTES } from "@/lib/constants";
import { getSignedInUserId } from "@/lib/services/auth";
import { createAdminClient } from "@/lib/supabase/admin";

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

type Client = NonNullable<Awaited<ReturnType<typeof createAdminClient>>>;

type Session =
  | { kind: "signed-out" }
  | { kind: "not-admin" }
  | { kind: "admin"; supabase: Client; userId: string; access: AdminAccess };

/**
 * Who is asking. The user comes from the verified Clerk session; the role and
 * its permissions come from Postgres (profiles.role through
 * get_my_admin_access), never from Clerk metadata. A blocked admin (turned off,
 * or without the required two-factor) is still "admin", with no permissions. Cached for one request only.
 */
export const readSession = cache(async function readSession(): Promise<Session> {
  const userId = await getSignedInUserId();
  if (!userId) return { kind: "signed-out" };
  const supabase = await createAdminClient(userId);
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
  if (session.access.blocked) {
    reportDenied(session.supabase, session.access.blocked);
    redirect(ROUTES.adminNoAccess);
  }
  if (permission !== null && !can(session.access, permission)) {
    reportDenied(session.supabase, permission);
    redirect(ROUTES.adminNoAccess);
  }
  return session;
}

/**
 * Record in the audit log that this admin was turned away, after the response
 * (spec 0017). `code` is the missing permission or why their access is
 * blocked. The database records the same refusal once in 10 minutes.
 */
export function reportDenied(supabase: Client, code: string) {
  after(async () => {
    const { error } = await supabase.rpc("admin_record_failure", failureArgs("open_page", code));
    if (error) console.error("audit: refusal not recorded", error.code);
  });
}

/**
 * For the "no access" page, which a blocked admin must be able to open.
 * Everyone who is not an admin goes where requireAdmin sends them.
 */
export async function requireAnyAdmin(returnTo: string): Promise<AdminAccess> {
  const session = await readSession();
  if (session.kind === "signed-out") redirect(ROUTES.loginThen(returnTo));
  if (session.kind === "not-admin") redirect(ROUTES.home);
  return session.access;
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

/**
 * Outbox jobs that gave up (spec 0004). Empty when there are none or on error.
 * The database returns photo jobs to roles with `workers`, and payment checks
 * to roles with `finance`.
 */
export async function listFailedJobs(): Promise<FailedJob[]> {
  const { supabase, access } = await requireAdmin(ROUTES.admin, null);
  if (!can(access, "workers") && !can(access, "finance")) return [];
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

/**
 * The newest changes, for the dashboard and Settings, limited by the database
 * to the caller's areas. The whole log is in admin-audit.ts.
 */
export async function listAdminActivity(
  limit: number,
  area: AuditArea | null = null,
): Promise<ActivityEvent[] | null> {
  const { supabase } = await requireAdmin(ROUTES.admin, null);
  const { data, error } = await supabase.rpc("admin_list_activity", { p_area: area, p_limit: limit });
  if (error) return null;
  return ((data ?? []) as ActivityRow[]).map(activityFromRow).filter((e) => e !== null);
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

/** All categories with their subcategories, active or not. RLS lets admins read inactive ones. */
export async function listAdminCategories(): Promise<AdminCategory[] | null> {
  const { supabase } = await requireAdmin(ROUTES.adminWorkers, "workers");
  const [{ data, error }, subs] = await Promise.all([
    supabase.from("categories").select("id, slug, name, sort_order, is_active").order("sort_order").order("name"),
    supabase.from("subcategories").select("id, category_id, name, is_active").order("sort_order").order("name"),
  ]);
  if (error || subs.error) return null;
  return (data ?? []).map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    sortOrder: c.sort_order,
    isActive: c.is_active,
    subcategories: (subs.data ?? [])
      .filter((s) => s.category_id === c.id)
      .map((s) => ({ id: s.id, name: s.name, isActive: s.is_active })),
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

/** The filters as arguments of admin_list_payments and admin_export_payments. */
function paymentArgs(filters: PaymentFilters) {
  return {
    p_search: filters.search || null,
    p_status: filters.status,
    p_provider: filters.provider,
    p_from: filters.since,
    p_to: filters.until,
    p_check: filters.check,
  };
}

/** One page of payments. Searching, filtering, sorting and paging run in the database. No phone numbers. */
export async function listAdminPayments(filters: PaymentFilters): Promise<Page<AdminPaymentListItem> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminPayments, "finance");
  const { data, error } = await supabase.rpc("admin_list_payments", {
    ...paymentArgs(filters),
    p_sort: filters.sort,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(filters.page, ADMIN_PAGE_SIZE),
  });
  if (error) return null;
  return toPage(data as AdminPaymentListRow[] | null, filters.page, paymentListItemFromRow, ADMIN_PAGE_SIZE);
}

/** The figures, trends and providers of one period (live payments only). */
export async function getPaymentAnalytics(period: Period): Promise<PaymentAnalytics | null> {
  const { supabase } = await requireAdmin(ROUTES.adminPayments, "finance");
  const { data, error } = await supabase.rpc("admin_payment_analytics", {
    p_from: period.from,
    p_to: period.to,
    p_bucket: period.view,
  });
  return error ? null : paymentAnalyticsFromJson(data);
}

/** The providers in the database, for the filter. null when they could not be loaded. */
export async function listPaymentProviders(): Promise<PaymentProvider[] | null> {
  const { supabase } = await requireAdmin(ROUTES.adminPayments, "finance");
  const { data, error } = await supabase.rpc("admin_list_payment_providers");
  return error ? null : paymentProvidersFromRows(data);
}

/** One payment with its customer, worker, purchase and refund. null if there is none. */
export async function getAdminPayment(id: string): Promise<AdminPaymentDetail | null | "error"> {
  const { supabase } = await requireAdmin(ROUTES.adminPayment(id), "finance");
  const { data, error } = await supabase.rpc("admin_get_payment", { p_id: id });
  if (error) return "error";
  const row = (data as AdminPaymentDetailRow[] | null)?.[0];
  if (!row) return null;
  return paymentDetailFromRow(row) ?? "error";
}

/** Status changes and provider events of one payment, oldest first. null when they could not be loaded. */
export async function getPaymentHistory(id: string): Promise<PaymentHistory | null> {
  const { supabase } = await requireAdmin(ROUTES.adminPayment(id), "finance");
  const { data, error } = await supabase.rpc("admin_payment_history", { p_id: id });
  return error ? null : paymentHistoryFromJson(data);
}

/**
 * Every payment that matches, as text cells for a CSV file. For a Route
 * Handler: it reports a missing session instead of redirecting. The database
 * checks the permission, limits rows and exports per hour, and logs it.
 */
export async function exportAdminPayments(
  filters: PaymentFilters,
): Promise<{ ok: true; rows: string[][] } | { ok: false; reason: "signedOut" | AdminErrorKind }> {
  const session = await readSession();
  if (session.kind === "signed-out") return { ok: false, reason: "signedOut" };
  if (session.kind === "not-admin") return { ok: false, reason: "forbidden" };
  if (!can(session.access, "finance")) {
    reportDenied(session.supabase, session.access.blocked ?? "finance");
    return { ok: false, reason: "forbidden" };
  }
  const { data, error } = await session.supabase.rpc("admin_export_payments", paymentArgs(filters));
  if (error) return { ok: false, reason: adminErrorKind(error.code) };
  const rows = exportCells(data);
  return rows ? { ok: true, rows } : { ok: false, reason: "generic" };
}

/* Reports and analytics (spec 0015). Every figure is computed in the database. */

function reportArgs(period: Period, f: ReportFilters) {
  return { p_from: period.from, p_to: period.to, p_category: f.category, p_location: f.location, p_provider: f.provider };
}

/** The figures of one report. null when they could not be loaded or are not usable. */
export async function getAdminReport(period: Period, filters: ReportFilters): Promise<Report | null> {
  const { supabase } = await requireAdmin(ROUTES.adminReports, "finance");
  const { data, error } = await supabase.rpc("admin_report", {
    ...reportArgs(period, filters),
    p_report: filters.report,
    p_bucket: period.view,
  });
  return error ? null : reportFromJson(filters.report, data);
}

/** Categories (hidden ones too), locations and providers to filter by. */
export const getReportFilterOptions = cache(async function getReportFilterOptions(): Promise<ReportFilterOptions | null> {
  const { supabase } = await requireAdmin(ROUTES.adminReports, "finance");
  const { data, error } = await supabase.rpc("admin_report_filters");
  return error ? null : filterOptionsFromJson(data);
});

/** A page of rows that were mapped together, so one bad row fails the page instead of vanishing. */
function countedPage<T>(rows: unknown, page: number, map: (rows: unknown) => T[] | null, size: number): Page<T> | null {
  const items = map(rows);
  if (!items) return null;
  const total = Number((rows as { total_count?: unknown }[])[0]?.total_count ?? 0) || 0;
  return { items, total, page, totalPages: Math.max(1, Math.ceil(total / size)) };
}

/** One page of the workers with activity in the period. No contact details. */
export async function listReportWorkers(period: Period, filters: ReportFilters): Promise<Page<WorkerLine> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminReports, "finance");
  const { data, error } = await supabase.rpc("admin_report_workers", {
    ...reportArgs(period, filters),
    p_sort: filters.sort,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(filters.page, ADMIN_PAGE_SIZE),
  });
  return error ? null : countedPage(data, filters.page, workerLinesFromRows, ADMIN_PAGE_SIZE);
}

/** One page of the live payments started in the period. No customer names. */
export async function listReportPayments(period: Period, filters: ReportFilters): Promise<Page<PaymentLine> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminReports, "finance");
  const { data, error } = await supabase.rpc("admin_report_payments", {
    ...reportArgs(period, filters),
    p_status: filters.status,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(filters.page, ADMIN_PAGE_SIZE),
  });
  return error ? null : countedPage(data, filters.page, paymentLinesFromRows, ADMIN_PAGE_SIZE);
}

/** Earlier exports, newest first. */
export async function listReportExports(page: number, size: number = ADMIN_PAGE_SIZE): Promise<Page<ReportExport> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminReportHistory, "finance");
  const { data, error } = await supabase.rpc("admin_list_report_exports", { p_limit: size, p_offset: pageOffset(page, size) });
  if (error) return null;
  return toPage(data as { total_count: number | string }[] | null, page, reportExportFromRow, size);
}

/**
 * A report with all its rows, for a file. For a Route Handler: it reports a
 * missing session instead of redirecting. The database checks the permission,
 * limits rows and exports per hour, and logs it.
 */
export async function exportAdminReport(
  period: Period,
  filters: ReportFilters,
  format: ReportFormat,
): Promise<
  | { ok: true; report: Report; rows: { workers?: WorkerLine[]; payments?: PaymentLine[] }; options: ReportFilterOptions | null }
  | { ok: false; reason: "signedOut" | AdminErrorKind }
> {
  const session = await readSession();
  if (session.kind === "signed-out") return { ok: false, reason: "signedOut" };
  if (session.kind === "not-admin") return { ok: false, reason: "forbidden" };
  if (!can(session.access, "finance")) {
    reportDenied(session.supabase, session.access.blocked ?? "finance");
    return { ok: false, reason: "forbidden" };
  }
  const [{ data, error }, options] = await Promise.all([
    session.supabase.rpc("admin_export_report", {
      ...reportArgs(period, filters),
      p_report: filters.report,
      p_format: format,
      p_bucket: period.view,
      p_status: filters.status,
      p_sort: filters.sort,
    }),
    getReportFilterOptions(),
  ]);
  if (error) return { ok: false, reason: adminErrorKind(error.code) };
  const json = data as { report?: unknown; rows?: unknown } | null;
  const report = reportFromJson(filters.report, json?.report);
  const workers = filters.report === "workers" ? workerLinesFromRows(json?.rows) : undefined;
  const payments = filters.report === "payments" ? paymentLinesFromRows(json?.rows) : undefined;
  if (!report || workers === null || payments === null) return { ok: false, reason: "generic" };
  return { ok: true, report, rows: { workers, payments }, options };
}
