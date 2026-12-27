/**
 * Pure helpers for the Audit Logs page and one event's page (spec 0017):
 * filters, action types, old and new values, and the export's cells. No
 * Supabase or Next.js imports, so this file can be unit-tested directly.
 */

import type { AdminAccess } from "./admin-access.ts";
import {
  activityActor,
  activityFromRow,
  AUDIT_AREAS,
  describeActivity,
  type ActivityEvent,
  type ActivityRow,
  type AuditArea,
} from "./admin-activity.ts";
import { addDays, parseDay } from "./admin-dashboard.ts";
import { dayAndTime } from "./admin-payments.ts";
import { adminErrorKind } from "./admin.ts";
import type { AuditAction } from "./audit-actions.ts";
import { ADMIN_TEXT, SUPPORT_TEXT } from "./constants.ts";
import { formatEtb } from "./pricing.ts";

const t = ADMIN_TEXT.auditLog;

export const AUDIT_PAGE_SIZE = 20;
/** The database counts at most this many events for one filter. */
export const AUDIT_MAX_TOTAL = 10_000;
/** Without dates the page covers this many days, today included. */
export const AUDIT_DEFAULT_DAYS = 30;
const SEARCH_MAX = 80;

export const AUDIT_RESULTS = ["success", "failed", "denied"] as const;
export type AuditResult = (typeof AUDIT_RESULTS)[number];

export const AUDIT_TYPES = ["created", "updated", "deleted", "status", "access", "signin", "money", "export"] as const;
export type AuditType = (typeof AUDIT_TYPES)[number];

/** What sort of action each recorded event is. A test compares this with the migrations. */
export const KIND_TYPES: Readonly<Record<string, AuditType | null>> = {
  worker_created: "created",
  worker_verified: "status",
  worker_rejected: "status",
  worker_suspended: "status",
  worker_restored: "status",
  worker_status_changed: "status",
  worker_listed: "status",
  worker_hidden: "status",
  worker_price_changed: "updated",
  worker_photo_changed: "updated",
  worker_photo_added: "updated",
  worker_photo_removed: "updated",
  worker_main_photo_changed: "updated",
  worker_private_details_changed: "updated",
  worker_updated: "updated",
  worker_deleted: "deleted",
  worker_phone_added: "updated",
  worker_phone_changed: "updated",
  worker_phone_removed: "updated",
  category_created: "created",
  category_updated: "updated",
  category_deleted: "deleted",
  subcategory_created: "created",
  subcategory_updated: "updated",
  subcategory_deleted: "deleted",
  customer_registered: "created",
  customer_deleted: "deleted",
  customer_disabled: "status",
  customer_enabled: "status",
  customer_details_changed: "updated",
  customer_note_added: "created",
  customer_note_deleted: "deleted",
  customer_message_sent: "created",
  customers_exported: "export",
  role_changed: "access",
  admin_turned_off: "access",
  admin_turned_on: "access",
  admin_details_changed: "updated",
  admin_signed_out: "signin",
  contact_purchased: "money",
  access_removed: "access",
  payment_confirmed: "money",
  payment_needs_review: "money",
  payment_failed: "money",
  payment_cancelled: "money",
  payment_issue_resolved: "money",
  payment_check_requested: "money",
  payment_provider_changed: "updated",
  payments_exported: "export",
  report_exported: "export",
  refund_recorded: "money",
  settings_changed: "updated",
  maintenance_on: "status",
  maintenance_off: "status",
  two_factor_required: "access",
  two_factor_optional: "access",
  price_rules_changed: "updated",
  job_failed: "status",
  job_retried: "status",
  admin_session_started: "signin",
  admin_session_left: "signin",
  admin_session_ended: "signin",
  admin_session_revoked: "signin",
  access_denied: "access",
  audit_exported: "export",
  notification_preferences_changed: "updated",
  ticket_created: "created",
  ticket_customer_replied: "created",
  ticket_replied: "created",
  ticket_note_added: "created",
  ticket_assigned: "updated",
  ticket_priority_changed: "updated",
  ticket_category_changed: "updated",
  ticket_status_changed: "status",
  ticket_reopened: "status",
  ticket_payment_linked: "updated",
  /** It has the type of the action that failed. */
  action_failed: null,
};

/** The same for an action that was refused, which is recorded by the name of the action. */
export const ACTION_TYPES: Readonly<Record<AuditAction, AuditType>> = {
  admin_save_worker: "updated",
  admin_review_worker: "status",
  admin_update_workers: "updated",
  admin_delete_worker: "deleted",
  admin_add_worker_photo: "updated",
  admin_set_main_photo: "updated",
  admin_remove_worker_photo: "updated",
  admin_reorder_categories: "updated",
  admin_reorder_subcategories: "updated",
  categories: "updated",
  subcategories: "updated",
  admin_set_customer_disabled: "status",
  admin_update_customer: "updated",
  admin_add_customer_note: "created",
  admin_delete_customer_note: "deleted",
  admin_send_customer_message: "created",
  admin_export_customers: "export",
  admin_record_refund: "money",
  admin_resolve_payment_issue: "money",
  admin_request_payment_check: "money",
  admin_export_payments: "export",
  admin_export_report: "export",
  admin_set_payment_provider: "updated",
  admin_grant_role: "access",
  admin_update_admin: "access",
  admin_remove_admin: "access",
  admin_set_admin_active: "access",
  admin_record_sign_out: "signin",
  admin_save_general: "updated",
  admin_set_maintenance: "status",
  admin_set_brand_image: "updated",
  admin_save_price_rules: "updated",
  admin_set_require_2fa: "access",
  admin_save_notification_preferences: "updated",
  admin_retry_job: "status",
  admin_create_ticket: "created",
  admin_reply_to_ticket: "created",
  admin_add_ticket_note: "created",
  admin_assign_ticket: "updated",
  admin_set_ticket_priority: "updated",
  admin_set_ticket_category: "updated",
  admin_set_ticket_status: "status",
  admin_link_ticket_payment: "updated",
  open_page: "access",
  admin_export_audit_events: "export",
};

/* Filters ------------------------------------------------------------------ */

export type AuditFilters = {
  /** Part of an administrator's name or email. */
  admin: string;
  /** Words from the Action column. */
  action: string;
  area: AuditArea | null;
  type: AuditType | null;
  result: AuditResult | null;
  from: string;
  to: string;
  /** false: the default period, which stays out of the address. */
  customDates: boolean;
};

type RawParams = Record<string, string | string[] | undefined>;

export function readAuditFilters(raw: RawParams, today: string): AuditFilters {
  const one = (name: string) => {
    const v = raw[name];
    return Array.isArray(v) ? v[0] : v;
  };
  const words = (name: string) => (one(name) ?? "").trim().slice(0, SEARCH_MAX);
  const days = AUDIT_DEFAULT_DAYS - 1;
  const since = parseDay(one("from"));
  const until = parseDay(one("to"));
  let from = since ?? addDays(until ?? today, -days);
  let to = until ?? today;
  if (from > to) [from, to] = [to, from];
  return {
    admin: words("admin"),
    action: words("action"),
    area: AUDIT_AREAS.find((a) => a === one("area")) ?? null,
    type: AUDIT_TYPES.find((a) => a === one("type")) ?? null,
    result: AUDIT_RESULTS.find((a) => a === one("result")) ?? null,
    from,
    to,
    customDates: from !== addDays(today, -days) || to !== today,
  };
}

/** The filters as address or form fields, without the ones that are not set. */
export function auditParams(f: AuditFilters): Record<string, string> {
  const all = {
    admin: f.admin,
    action: f.action,
    area: f.area,
    type: f.type,
    result: f.result,
    from: f.customDates ? f.from : null,
    to: f.customDates ? f.to : null,
  };
  return Object.fromEntries(Object.entries(all).filter((e): e is [string, string] => Boolean(e[1])));
}

export function isFiltered(f: AuditFilters): boolean {
  return Object.keys(auditParams(f)).length > 0;
}

export function auditHref(path: string, filters: AuditFilters, page = 1): string {
  const q = new URLSearchParams(auditParams(filters));
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

/**
 * The event kinds and refused actions that fit the words and the action type.
 * An event fits when it is in either list; null means no such filter. Words
 * are matched against the labels on the page, so this follows a translation.
 */
export function auditMatch(f: Pick<AuditFilters, "action" | "type">): { kinds: string[] | null; actions: string[] | null } {
  if (!f.action && !f.type) return { kinds: null, actions: null };
  const words = f.action.toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (label: string) => words.every((w) => label.toLowerCase().includes(w));
  const labels = ADMIN_TEXT.activity.kinds;
  const kinds = Object.keys(KIND_TYPES).filter((k) => (!f.type || KIND_TYPES[k] === f.type) && fits(labels[k] ?? k));
  const actions = (Object.keys(ACTION_TYPES) as AuditAction[]).filter(
    (a) =>
      (!f.type || ACTION_TYPES[a] === f.type) &&
      // "failed" with a type means the failures of that type.
      fits(f.type ? `${labels.action_failed} ${ADMIN_TEXT.activity.actions[a]}` : ADMIN_TEXT.activity.actions[a]),
  );
  return { kinds, actions };
}

/** Arguments shared by the list and the export. */
export function auditArgs(f: AuditFilters) {
  const { kinds, actions } = auditMatch(f);
  return {
    p_admin: f.admin || null,
    p_kinds: kinds,
    p_actions: actions,
    p_area: f.area,
    p_result: f.result,
    p_from: f.from,
    p_to: f.to,
  };
}

/* Events --------------------------------------------------------------------- */

export type AuditChange = {
  field: string;
  /** null: there was no value. */
  from: string | null;
  to: string | null;
  /** false: only the field's name is recorded, because the value is personal. */
  kept: boolean;
};

export type AuditEvent = ActivityEvent & {
  /** null without the permission to see it, after 90 days, or when it was not known. */
  request: { ip: string | null; verified: boolean; userAgent: string | null } | null;
  changes: AuditChange[];
};

export type AuditRow = Omit<ActivityRow, "total_count"> & {
  ip?: string | null;
  ip_verified?: boolean | null;
  user_agent?: string | null;
};

export function auditEventFromRow(row: AuditRow): AuditEvent | null {
  const event = activityFromRow({ ...row, total_count: 0 });
  if (!event) return null;
  const ip = row.ip ?? null;
  const userAgent = row.user_agent ?? null;
  return {
    ...event,
    request: ip || userAgent ? { ip, verified: row.ip_verified === true, userAgent } : null,
    changes: changesFrom(event, row.details ?? {}),
  };
}

/** The status a kind of event always moves from and to. */
const SWITCHES: Readonly<Record<string, [field: string, from: boolean, to: boolean]>> = {
  maintenance_on: ["maintenance", false, true],
  maintenance_off: ["maintenance", true, false],
  two_factor_required: ["two factor", false, true],
  two_factor_optional: ["two factor", true, false],
  customer_disabled: ["unlocking", true, false],
  customer_enabled: ["unlocking", false, true],
  admin_turned_off: ["admin access", true, false],
  admin_turned_on: ["admin access", false, true],
};

function valueText(field: string, v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "boolean") return v ? t.yes : t.no;
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.map((x) => valueText(field, x)).filter(Boolean).join(", ") || null;
  if (typeof v !== "string") return null;
  if (field === "availability") return (ADMIN_TEXT.availability as Record<string, string>)[v] ?? v;
  if (field === "mode") return (ADMIN_TEXT.payments.modes as Record<string, string>)[v] ?? v;
  return v;
}

/** A ticket's category, priority or status. The three share no value. */
function ticketWords(v: unknown): string | null {
  const s = SUPPORT_TEXT;
  const labels: Record<string, string> = { ...s.categories, ...s.priorities, ...s.statuses };
  return typeof v === "string" && v ? (labels[v] ?? v) : null;
}

function changesFrom(e: ActivityEvent, details: Record<string, unknown>): AuditChange[] {
  const out: AuditChange[] = [];
  const add = (field: string, from: string | null, to: string | null) => out.push({ field, from, to, kept: true });
  const money = (v: unknown) => (typeof v === "number" ? formatEtb(v) : null);

  if (e.oldStatus && e.status) {
    const status = (s: string) =>
      (ADMIN_TEXT.verification as Record<string, string>)[s] ?? ADMIN_TEXT.paymentStatuses[s] ?? s;
    add("status", status(e.oldStatus), status(e.status));
  }
  if (e.oldPriceSantim !== null && e.priceSantim !== null) add("price", money(e.oldPriceSantim), money(e.priceSantim));
  if (e.kind === "role_changed") {
    const role = (r: string | null) => ADMIN_TEXT.roles[r ?? "customer"] ?? r;
    add("role", role(e.oldRole), role(e.role));
  }
  if (e.kind === "price_rules_changed") {
    for (const key of ["default", "min", "max"]) {
      const [from, to] = [money(details[`old_${key}`]), money(details[key])];
      if (from !== to) add(`${key} price`, from, to);
    }
  }
  const moved = SWITCHES[e.kind];
  if (moved) add(moved[0], valueText(moved[0], moved[1]), valueText(moved[0], moved[2]));

  if (details.changes && typeof details.changes === "object") {
    for (const [field, change] of Object.entries(details.changes)) {
      if (!change || typeof change !== "object") continue;
      const { from, to } = change as { from?: unknown; to?: unknown };
      const words = e.area === "support" ? ticketWords : (v: unknown) => valueText(field, v);
      add(field, words(from), words(to));
    }
  }
  for (const field of e.changed) {
    if (!out.some((c) => c.field === field)) out.push({ field, from: null, to: null, kept: false });
  }
  return out;
}

/** "EV-000123" */
export function eventCode(id: number): string {
  return `EV-${String(id).padStart(6, "0")}`;
}

/** Event ids are whole numbers from the database. */
export function isEventId(id: string): boolean {
  return /^[1-9]\d{0,14}$/.test(id);
}

export function fieldLabel(field: string): string {
  return t.fields[field] ?? field;
}

/** How it ended, in one sentence. */
export function resultReason(e: ActivityEvent): string {
  if (e.result === "success") return t.reasons.success;
  const code = e.code ?? "";
  if (e.action === "open_page") return t.reasons.pages[code] ?? t.reasons.denied;
  if (e.result === "denied") return t.reasons.denied;
  return t.reasons.failed(ADMIN_TEXT.errors[adminErrorKind(code)], code);
}

export type AuditDetail = { event: AuditEvent; related: ActivityEvent[] };

export function auditDetailFromJson(json: unknown): AuditDetail | null {
  const j = json as { event?: AuditRow | null; related?: unknown } | null;
  const event = j?.event ? auditEventFromRow(j.event) : null;
  if (!event) return null;
  const related = Array.isArray(j?.related) ? (j.related as AuditRow[]) : [];
  return { event, related: related.map(auditEventFromRow).filter((e) => e !== null) };
}

/* Figures -------------------------------------------------------------------- */

export type AuditOverview = {
  total: number;
  activeAdmins: number;
  succeeded: number;
  notSucceeded: number;
  /** null without the `roles` permission. */
  securityAlerts: number | null;
};

export function overviewFromRow(row: Record<string, unknown> | null | undefined): AuditOverview | null {
  const n = (key: string) => {
    const v = row?.[key];
    return v === null || v === undefined || !Number.isSafeInteger(Number(v)) ? null : Number(v);
  };
  const [total, activeAdmins, succeeded, notSucceeded] = [n("total"), n("active_admins"), n("succeeded"), n("not_succeeded")];
  if (total === null || activeAdmins === null || succeeded === null || notSucceeded === null) return null;
  return { total, activeAdmins, succeeded, notSucceeded, securityAlerts: n("security_alerts") };
}

/* Export --------------------------------------------------------------------- */

/** The rows of the CSV, in the order of `ADMIN_TEXT.auditLog.exportCsv.columns`. null when the answer is not usable. */
export function auditExportCells(json: unknown, access: Pick<AdminAccess, "permissions">): string[][] | null {
  if (!Array.isArray(json)) return null;
  return (json as AuditRow[]).map((row) => {
    const e = auditEventFromRow(row);
    // An area this version does not know is still exported: a gap would look like a deleted entry.
    if (!e) return [eventCode(Number(row.id)), "", "", "", "", row.area, row.kind, "", "", "", ""];
    const { day, time } = dayAndTime(e.occurredAt);
    const who = activityActor(e);
    const { title, subject } = describeActivity(e, access);
    return [
      eventCode(e.id),
      day,
      time,
      who.name,
      who.role ?? "",
      t.areas[e.area],
      title,
      subject,
      t.results[e.result],
      e.result === "success" ? "" : resultReason(e),
      e.changes.map((c) => `${fieldLabel(c.field)}: ${changeText(c)}`).join("; "),
    ];
  });
}

export function changeText(c: AuditChange): string {
  return c.kept ? ADMIN_TEXT.activity.fromTo(c.from ?? t.notSet, c.to ?? t.notSet) : t.notKept;
}
