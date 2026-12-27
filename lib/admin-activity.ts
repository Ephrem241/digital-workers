/**
 * Pure helpers for audit events, wherever they are shown: mapping rows and
 * putting them in words. The Audit Logs page adds admin-audit.ts. No Supabase or Next.js imports, so
 * this file can be unit-tested directly.
 *
 * Events are written by database triggers (migration 0014). They hold ids;
 * the names come from the rows those ids still point to, so a deleted person
 * has no name here.
 */

import { can, type AdminAccess } from "./admin-access.ts";
import { AUDIT_ACTIONS, type AuditAction } from "./audit-actions.ts";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "./constants.ts";
import { ticketCode } from "./support.ts";
import { formatEtb } from "./pricing.ts";

export const AUDIT_AREAS = ["worker", "category", "customer", "purchase", "support", "finance", "role", "settings", "system", "security"] as const;
export type AuditArea = (typeof AUDIT_AREAS)[number];

/** Areas this admin can filter by. The database applies the same rule. */
export function visibleAreas(access: Pick<AdminAccess, "permissions">): AuditArea[] {
  const seen: Record<AuditArea, boolean> = {
    worker: can(access, "workers"),
    category: can(access, "workers"),
    customer: can(access, "customers"),
    purchase: can(access, "customers") || can(access, "finance"),
    support: can(access, "customers"),
    finance: can(access, "finance"),
    role: can(access, "roles"),
    settings: can(access, "settings"),
    system: can(access, "settings"),
    security: can(access, "roles"),
  };
  return AUDIT_AREAS.filter((a) => seen[a]);
}

export type ActivityEvent = {
  id: number;
  occurredAt: string;
  area: AuditArea;
  kind: string;
  /** Changes are always "success"; a refusal is an event of its own (spec 0017). */
  result: "success" | "failed" | "denied";
  /** What was refused, and the error code or missing permission. */
  action: AuditAction | null;
  code: string | null;
  /** null when no signed-in user did it (the provider, the webhook, SQL). */
  actor: { name: string; role: string | null } | null;
  /** null when the event has no worker, or the worker was deleted. */
  worker: { id: string; name: string; profession: string; photoKey: string | null } | null;
  /** The customer, or the admin whose role changed. The name can be empty. */
  profile: { id: string; name: string } | null;
  paymentId: string | null;
  amountSantim: number | null;
  category: string | null;
  subcategory: string | null;
  changed: string[];
  oldStatus: string | null;
  status: string | null;
  oldPriceSantim: number | null;
  priceSantim: number | null;
  oldRole: string | null;
  role: string | null;
  issue: string | null;
  revokedAccess: boolean;
  testMode: boolean;
  /** A payment provider's code, when its settings changed. */
  provider: string | null;
  /** What happened to that provider. */
  providerState: "enabled" | "disabled" | "removed" | null;
  /** How many payments were exported. */
  rows: number | null;
  /** Which report was exported, and as what. */
  report: string | null;
  format: string | null;
  /** The background job that failed or was tried again. */
  job: string | null;
  /** The number of the support ticket. */
  ticket: number | null;
  /** The new price rules, when they changed. */
  priceRules: { defaultSantim: number | null; minSantim: number; maxSantim: number } | null;
  /** Copied from older records when the log was created, so without an actor. */
  backfilled: boolean;
};

/** Row returned by `admin_list_activity`. */
export type ActivityRow = {
  id: number | string;
  occurred_at: string;
  area: string;
  kind: string;
  /** Only in the Audit Logs functions; the others return successes only. */
  result?: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  worker_id: string | null;
  worker_name: string | null;
  worker_profession: string | null;
  worker_photo_key: string | null;
  profile_id: string | null;
  profile_name: string | null;
  payment_id: string | null;
  amount_santim: number | null;
  details: Record<string, unknown> | null;
  total_count: number | string;
};

const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const santim = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null);

/** null for an area this version does not know, so it is skipped, not shown wrongly. */
export function activityFromRow(row: ActivityRow): ActivityEvent | null {
  const area = AUDIT_AREAS.find((a) => a === row.area);
  if (!area) return null;
  const d = row.details ?? {};
  return {
    id: Number(row.id),
    occurredAt: row.occurred_at,
    area,
    kind: row.kind,
    // An unknown result is not shown as a success.
    result: row.result === undefined || row.result === "success" ? "success" : row.result === "denied" ? "denied" : "failed",
    action: typeof d.action === "string" && Object.hasOwn(AUDIT_ACTIONS, d.action) ? (d.action as AuditAction) : null,
    code: text(d.code),
    actor: row.actor_id ? { name: row.actor_name ?? "", role: row.actor_role } : null,
    worker:
      row.worker_id && row.worker_name
        ? { id: row.worker_id, name: row.worker_name, profession: row.worker_profession ?? "", photoKey: row.worker_photo_key }
        : null,
    profile: row.profile_id ? { id: row.profile_id, name: row.profile_name ?? "" } : null,
    paymentId: row.payment_id,
    amountSantim: santim(row.amount_santim),
    category: text(d.category),
    subcategory: text(d.subcategory),
    changed: Array.isArray(d.changed) ? d.changed.filter((c): c is string => typeof c === "string") : [],
    oldStatus: text(d.old_status),
    status: text(d.status),
    oldPriceSantim: santim(d.old_price_santim),
    priceSantim: santim(d.price_santim),
    oldRole: text(d.old_role),
    role: text(d.role),
    issue: text(d.issue),
    revokedAccess: d.revoked_access === true,
    testMode: d.mode === "test",
    provider: text(d.provider),
    providerState:
      row.kind !== "payment_provider_changed" ? null : d.removed === true ? "removed" : d.enabled === true ? "enabled" : "disabled",
    rows: santim(d.rows),
    report: text(d.report),
    format: text(d.format),
    job: text(d.job),
    ticket: santim(d.ticket),
    priceRules:
      row.kind === "price_rules_changed" && santim(d.min) !== null && santim(d.max) !== null
        ? { defaultSantim: santim(d.default), minSantim: santim(d.min) ?? 0, maxSantim: santim(d.max) ?? 0 }
        : null,
    backfilled: d.backfilled === true,
  };
}

/**
 * The event in words: what happened, to which record, and a link when that
 * record still exists and this admin may open it.
 */
export function describeActivity(
  e: ActivityEvent,
  access: Pick<AdminAccess, "permissions">,
): { title: string; subject: string; href: string | null } {
  const t = ADMIN_TEXT.activity;
  const title = t.kinds[e.kind] ?? e.kind;
  const join = (parts: (string | null | false)[]) => parts.filter(Boolean).join(" – ");
  const role = (r: string | null) => (r ? (ADMIN_TEXT.roles[r] ?? r) : "");
  const status = (s: string | null) => (s ? ((ADMIN_TEXT.verification as Record<string, string>)[s] ?? s) : "");
  const person = e.profile ? e.profile.name || t.unnamed : t.deletedAccount;
  const amount = e.amountSantim === null ? null : formatEtb(e.amountSantim);

  if (e.result !== "success") {
    const target = e.worker?.name ?? (e.profile && person) ?? amount;
    return { title, subject: join([e.action && t.actions[e.action], target]) || t.system, href: subjectHref(e, access) };
  }

  switch (e.area) {
    case "worker": {
      const extra: (string | null)[] = [];
      if (e.kind === "worker_status_changed" && e.status) extra.push(t.fromTo(status(e.oldStatus), status(e.status)));
      if (e.oldPriceSantim !== null && e.priceSantim !== null) {
        extra.push(t.fromTo(formatEtb(e.oldPriceSantim), formatEtb(e.priceSantim)));
      }
      if (e.kind === "worker_updated" || (e.changed.length > 1 && e.kind !== "worker_created")) {
        extra.push(t.changed(e.changed.join(", ")));
      }
      return {
        title,
        subject: join([e.worker?.name ?? t.deletedWorker, ...(extra.length > 0 ? extra : [e.worker?.profession ?? null])]),
        href: e.worker && can(access, "workers") ? ROUTES.adminWorker(e.worker.id) : null,
      };
    }
    case "category":
      return {
        title,
        subject: join([e.category, e.subcategory, e.changed.length > 0 && t.changed(e.changed.join(", "))]),
        href: e.kind !== "category_deleted" && can(access, "workers") ? ROUTES.adminCategories : null,
      };
    case "customer":
      if (e.kind === "customers_exported") {
        return { title, subject: t.exportedCustomers(e.rows ?? 0), href: can(access, "customers") ? ROUTES.adminCustomers : null };
      }
      return {
        title,
        subject: join([person, e.changed.length > 0 && t.changed(e.changed.join(", "))]),
        href:
          e.profile && e.kind !== "customer_deleted" && can(access, "customers") ? ROUTES.adminCustomer(e.profile.id) : null,
      };
    case "support": {
      const s = SUPPORT_TEXT;
      return {
        title,
        subject: join([
          e.ticket !== null && ticketCode(e.ticket),
          (s.categories as Record<string, string>)[e.category ?? ""],
          person,
        ]),
        href: e.ticket !== null && can(access, "customers") ? ROUTES.adminTicket(e.ticket) : null,
      };
    }
    case "role":
      return {
        title,
        subject: join([
          person,
          e.kind === "role_changed" && t.fromTo(role(e.oldRole) || ADMIN_TEXT.roles.customer, role(e.role)),
          e.changed.length > 0 && t.changed(e.changed.join(", ")),
        ]),
        href: can(access, "roles") ? ROUTES.adminSettingsTab("admins") : null,
      };
    case "settings": {
      const r = e.priceRules;
      return {
        title,
        subject: r
          ? t.priceRules(r.defaultSantim === null ? null : formatEtb(r.defaultSantim), formatEtb(r.minSantim), formatEtb(r.maxSantim))
          : e.changed.length > 0
            ? t.changed(e.changed.join(", "))
            : t.platform,
        href: can(access, "settings")
          ? e.kind === "notification_preferences_changed"
            ? null // Each admin's own; nobody else can open them.
            : ROUTES.adminSettingsTab(r ? "pricing" : e.kind.startsWith("two_factor") ? "security" : "general")
          : null,
      };
    }
    case "system":
      return {
        title,
        subject: (e.job && (ADMIN_TEXT.dashboard.failedJobs.kind as Record<string, string>)[e.job]) || e.job || t.system,
        href: can(access, "settings") ? ROUTES.adminSettingsTab("system") : null,
      };
    case "security":
      if (e.kind === "audit_exported") return { title, subject: t.exportedEvents(e.rows ?? 0), href: null };
      return { title, subject: person, href: subjectHref(e, access) };
    case "purchase":
    case "finance": {
      // These three are about no single payment, so there is no worker to name.
      if (e.kind === "payments_exported") {
        return {
          title,
          subject: t.exportedRows(e.rows ?? 0),
          href: can(access, "finance") ? ROUTES.adminPayments : null,
        };
      }
      if (e.kind === "report_exported") {
        const r = ADMIN_TEXT.reports;
        const name = (r.names as Record<string, string>)[e.report ?? ""] ?? e.report ?? "";
        const format = (r.export.formats as Record<string, string>)[e.format ?? ""] ?? e.format ?? "";
        return {
          title,
          subject: t.exportedReport(name, format),
          href: can(access, "finance") ? ROUTES.adminReportHistory : null,
        };
      }
      if (e.kind === "payment_provider_changed") {
        return {
          title,
          subject: join([e.provider, e.providerState && t.providerStates[e.providerState], e.testMode && t.testProvider]),
          href: null,
        };
      }
      const note =
        e.kind === "refund_recorded"
          ? e.revokedAccess
            ? t.accessRemoved
            : t.accessKept
          : e.testMode
            ? t.testMode
            : null;
      return {
        title,
        subject: join([amount, e.worker?.name ?? t.deletedWorker, note]),
        href:
          e.paymentId && can(access, "finance")
            ? ROUTES.adminPayment(e.paymentId)
            : e.profile && can(access, "customers")
              ? ROUTES.adminCustomer(e.profile.id)
              : null,
      };
    }
  }
}

/** The page of the record a refused action or a sign-in was about. */
function subjectHref(e: ActivityEvent, access: Pick<AdminAccess, "permissions">): string | null {
  if (e.paymentId && can(access, "finance")) return ROUTES.adminPayment(e.paymentId);
  if (e.worker) return can(access, "workers") ? ROUTES.adminWorker(e.worker.id) : null;
  if (!e.profile) return null;
  // Sign-ins and role changes are about admins, the rest about customers.
  const area = e.action ? AUDIT_ACTIONS[e.action].area : e.area;
  if (area === "customer" || area === "support") return can(access, "customers") ? ROUTES.adminCustomer(e.profile.id) : null;
  return can(access, "roles") ? ROUTES.adminSettingsTab("admins") : null;
}

/** Who did it: a name and role, "System", or "Not recorded" for older records. */
export function activityActor(e: ActivityEvent): { name: string; role: string | null } {
  const t = ADMIN_TEXT.activity;
  if (e.actor) return { name: e.actor.name || t.unnamed, role: e.actor.role ? (ADMIN_TEXT.roles[e.actor.role] ?? e.actor.role) : null };
  return { name: e.backfilled ? t.notRecorded : t.system, role: null };
}
