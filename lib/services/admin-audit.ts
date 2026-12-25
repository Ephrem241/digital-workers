import "server-only";
import { pageOffset, toPage, type Page } from "@/lib/account";
import { can } from "@/lib/admin-access";
import { adminErrorKind, type AdminErrorKind } from "@/lib/admin";
import {
  AUDIT_PAGE_SIZE,
  auditArgs,
  auditDetailFromJson,
  auditEventFromRow,
  auditExportCells,
  overviewFromRow,
  type AuditDetail,
  type AuditEvent,
  type AuditFilters,
  type AuditOverview,
  type AuditRow,
} from "@/lib/admin-audit";
import { ROUTES } from "@/lib/constants";
import { readSession, reportDenied, requireAdmin } from "./admin";

/*
 * The audit log (spec 0017). Every admin role may open it; the database
 * returns only the areas each one may see, and IP addresses only with `roles`.
 * Never cache anything from this file.
 */

/** One page of entries, newest first. null when it could not be loaded. */
export async function listAuditEvents(filters: AuditFilters, page: number): Promise<Page<AuditEvent> | null> {
  const { supabase } = await requireAdmin(ROUTES.adminAuditLog, null);
  const { data, error } = await supabase.rpc("admin_list_audit_events", {
    ...auditArgs(filters),
    p_limit: AUDIT_PAGE_SIZE,
    p_offset: pageOffset(page, AUDIT_PAGE_SIZE),
  });
  if (error) return null;
  return toPage(data as (AuditRow & { total_count: number })[] | null, page, auditEventFromRow, AUDIT_PAGE_SIZE);
}

export async function getAuditOverview(filters: Pick<AuditFilters, "from" | "to">): Promise<AuditOverview | null> {
  const { supabase } = await requireAdmin(ROUTES.adminAuditLog, null);
  const { data, error } = await supabase.rpc("admin_audit_overview", { p_from: filters.from, p_to: filters.to });
  return error ? null : overviewFromRow((data as Record<string, unknown>[] | null)?.[0]);
}

/** null when it does not exist or belongs to an area this admin may not see. */
export async function getAuditEvent(id: string): Promise<AuditDetail | null | "error"> {
  const { supabase } = await requireAdmin(ROUTES.adminAuditLog, null);
  const { data, error } = await supabase.rpc("admin_get_audit_event", { p_id: Number(id) });
  if (error) return error.code === "P0002" ? null : "error";
  return auditDetailFromJson(data) ?? "error";
}

/** Every matching entry as text cells. The database checks the permission and the limits, and logs the export. */
export async function exportAuditEvents(
  filters: AuditFilters,
): Promise<{ ok: true; rows: string[][] } | { ok: false; reason: "signedOut" | AdminErrorKind }> {
  const session = await readSession();
  if (session.kind === "signed-out") return { ok: false, reason: "signedOut" };
  if (session.kind === "not-admin") return { ok: false, reason: "forbidden" };
  if (!can(session.access, "roles")) {
    reportDenied(session.supabase, session.access.blocked ?? "roles");
    return { ok: false, reason: "forbidden" };
  }
  const { data, error } = await session.supabase.rpc("admin_export_audit_events", auditArgs(filters));
  if (error) return { ok: false, reason: adminErrorKind(error.code) };
  const rows = auditExportCells(data, session.access);
  return rows ? { ok: true, rows } : { ok: false, reason: "generic" };
}
