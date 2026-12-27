/**
 * Pure helpers for the Notifications Center (spec 0018): filters, addresses,
 * mapping rows and putting them in words. No Supabase or Next.js imports, so
 * this file can be unit-tested directly.
 *
 * Who receives what is decided in Postgres (migration 0022). A notification
 * holds only its audit event; the names come from the live records.
 */

import { can, type AdminAccess, type AdminPermission } from "./admin-access.ts";
import { activityActor, activityFromRow, type ActivityEvent, type ActivityRow } from "./admin-activity.ts";
import { addDays, relativeTime } from "./admin-dashboard.ts";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "./constants.ts";
import { formatEtb } from "./pricing.ts";
import { asCategory, asPriority, asStatus, ticketCode, type TicketCategory, type TicketPriority, type TicketStatus } from "./support.ts";

const t = ADMIN_TEXT.notifications;
type Access = Pick<AdminAccess, "permissions">;

export const NOTIFICATIONS_PAGE_SIZE = 7;
/** How many the bell lists. */
export const BELL_SIZE = 10;
/** The database counts at most this many. */
export const NOTIFICATIONS_MAX_TOTAL = 10_000;
export const NOTIFICATION_SEARCH_MAX = 80;

export const NOTIFICATION_CATEGORIES = ["system", "payments", "workers", "customers", "support", "security"] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const NOTIFICATION_PRIORITIES = ["critical", "high", "normal", "info"] as const;
export type NotificationPriority = (typeof NOTIFICATION_PRIORITIES)[number];

/** Mirrors private.notification_rule, which decides. A test compares the two. */
export const NOTIFICATION_RULES: Readonly<Record<string, readonly [NotificationCategory, NotificationPriority]>> = {
  worker_created: ["workers", "high"],
  worker_status_changed: ["workers", "high"],
  worker_rejected: ["workers", "normal"],
  worker_suspended: ["workers", "normal"],
  worker_verified: ["workers", "info"],
  worker_restored: ["workers", "info"],
  payment_failed: ["payments", "high"],
  payment_needs_review: ["payments", "high"],
  payment_provider_changed: ["payments", "high"],
  refund_recorded: ["payments", "normal"],
  payment_confirmed: ["payments", "info"],
  contact_purchased: ["customers", "info"],
  customer_registered: ["customers", "info"],
  job_failed: ["system", "high"],
  maintenance_on: ["system", "high"],
  settings_changed: ["system", "normal"],
  price_rules_changed: ["system", "normal"],
  two_factor_required: ["system", "normal"],
  maintenance_off: ["system", "info"],
  access_denied: ["security", "critical"],
  role_changed: ["security", "critical"],
  admin_turned_on: ["security", "critical"],
  admin_session_revoked: ["security", "critical"],
  two_factor_optional: ["security", "critical"],
  admin_turned_off: ["security", "high"],
  /** High when the ticket is. */
  ticket_created: ["support", "normal"],
  ticket_customer_replied: ["support", "normal"],
  ticket_assigned: ["support", "normal"],
  ticket_reopened: ["support", "high"],
};

/** Any one of these is enough. */
const NEEDS: Record<NotificationCategory, readonly AdminPermission[]> = {
  workers: ["workers"],
  customers: ["customers"],
  payments: ["finance"],
  /** Finance gets only the money tickets, which the database decides. */
  support: ["customers", "finance"],
  system: ["settings"],
  security: ["roles"],
};
const mayUse = (access: Access, c: NotificationCategory) => NEEDS[c].some((p) => can(access, p));

/** The categories this role can receive, as in private.my_notification_categories. */
export function visibleCategories(access: Access): NotificationCategory[] {
  return NOTIFICATION_CATEGORIES.filter((c) => mayUse(access, c));
}

/* Filters ------------------------------------------------------------------- */

export const NOTIFICATION_STATES = ["unread", "read", "archived"] as const;
export const NOTIFICATION_SORTS = ["oldest", "priority"] as const;
export const NOTIFICATION_PERIODS = ["today", "7d", "30d"] as const;

export type NotificationFilters = {
  category: NotificationCategory | null;
  q: string;
  /** null: any time. */
  period: (typeof NOTIFICATION_PERIODS)[number] | null;
  priority: NotificationPriority | null;
  /** null: everything that is not archived. */
  state: (typeof NOTIFICATION_STATES)[number] | null;
  /** null: newest first. */
  sort: (typeof NOTIFICATION_SORTS)[number] | null;
};

type RawParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function readNotificationFilters(raw: RawParams): NotificationFilters {
  return {
    category: NOTIFICATION_CATEGORIES.find((v) => v === one(raw.category)) ?? null,
    q: (one(raw.q) ?? "").trim().slice(0, NOTIFICATION_SEARCH_MAX),
    period: NOTIFICATION_PERIODS.find((v) => v === one(raw.period)) ?? null,
    priority: NOTIFICATION_PRIORITIES.find((v) => v === one(raw.priority)) ?? null,
    state: NOTIFICATION_STATES.find((v) => v === one(raw.state)) ?? null,
    sort: NOTIFICATION_SORTS.find((v) => v === one(raw.sort)) ?? null,
  };
}

/** The notification that is open, or null. Ids are whole numbers from the database. */
export function openIdFromParam(raw: string | string[] | undefined): number | null {
  const v = one(raw) ?? "";
  return /^[1-9]\d{0,14}$/.test(v) ? Number(v) : null;
}

/** A search or a filter hides some of the category. */
export function isNarrowed(f: NotificationFilters): boolean {
  return Boolean(f.q || f.period || f.priority || f.state);
}

export function notificationsHref(
  path: string,
  f: NotificationFilters,
  { page = 1, open = null }: { page?: number; open?: number | null } = {},
): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(f)) if (value) q.set(key, value);
  if (page > 1) q.set("page", String(page));
  if (open !== null) q.set("open", String(open));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

/**
 * The kinds whose title fits the words, so a search follows the language of
 * the page. The database adds matches by name and payment reference.
 */
export function kindsMatching(q: string): string[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return Object.keys(NOTIFICATION_RULES).filter((k) => {
    const title = t.titles[k].toLowerCase();
    return words.every((w) => title.includes(w));
  });
}

/** Arguments of `admin_list_notifications`, without the page. `today` is the Ethiopian day. */
export function notificationArgs(f: NotificationFilters, today: string) {
  return {
    p_category: f.category,
    p_priority: f.priority,
    p_state: f.state,
    p_search: f.q || null,
    p_kinds: f.q ? kindsMatching(f.q) : null,
    p_from: f.period === null ? null : f.period === "today" ? today : addDays(today, f.period === "7d" ? -6 : -29),
    p_to: null,
    p_sort: f.sort,
  };
}

/* Rows ------------------------------------------------------------------------ */

export type AdminNotification = {
  id: number;
  category: NotificationCategory;
  priority: NotificationPriority;
  read: boolean;
  archived: boolean;
  /** The provider's reference. null without the `finance` permission. */
  reference: string | null;
  event: ActivityEvent;
};

export type NotificationRow = Omit<ActivityRow, "total_count"> & {
  notification_id: number | string;
  category: string;
  priority: string;
  read_at: string | null;
  archived_at: string | null;
  payment_reference: string | null;
};

/** null for a category or kind this version does not know, so it is skipped, not shown wrongly. */
export function notificationFromRow(row: NotificationRow): AdminNotification | null {
  const category = NOTIFICATION_CATEGORIES.find((c) => c === row.category);
  const priority = NOTIFICATION_PRIORITIES.find((p) => p === row.priority);
  const event = activityFromRow({ ...row, total_count: 0 });
  if (!category || !priority || !event || !Object.hasOwn(NOTIFICATION_RULES, event.kind)) return null;
  return {
    id: Number(row.notification_id),
    category,
    priority,
    read: row.read_at !== null,
    archived: row.archived_at !== null,
    reference: row.payment_reference,
    event,
  };
}

/** The record as it is now, next to the notification about it. */
export type NotificationDetail = {
  notification: AdminNotification;
  worker: { status: string; location: string; area: string | null; createdAt: string; photoId: string | null } | null;
  payment: { status: string; test: boolean; amountSantim: number } | null;
  person: { role: string; createdAt: string } | null;
  ticket: { id: number; status: TicketStatus; priority: TicketPriority; category: TicketCategory } | null;
};

const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

export function notificationDetailFromJson(json: unknown): NotificationDetail | null {
  const j = json as Record<string, Record<string, unknown> | null> | null;
  const notification = j?.notification ? notificationFromRow(j.notification as unknown as NotificationRow) : null;
  if (!j || !notification) return null;
  const { worker: w, payment: p, person, ticket: k } = j;
  const status = asStatus(k?.status);
  const priority = asPriority(k?.priority);
  const category = asCategory(k?.category);
  return {
    notification,
    worker: w && {
      status: text(w.status) ?? "",
      location: text(w.location) ?? "",
      area: text(w.area),
      createdAt: text(w.created_at) ?? "",
      photoId: text(w.photo_id),
    },
    payment: p && { status: text(p.status) ?? "", test: p.mode === "test", amountSantim: Number(p.amount_santim) || 0 },
    person: person && { role: text(person.role) ?? "", createdAt: text(person.created_at) ?? "" },
    ticket: k && status && priority && category ? { id: Number(k.id), status, priority, category } : null,
  };
}

export type NotificationOverview = {
  unread: number;
  total: number;
  today: number;
  /** The newest one shown: "mark all" stops here, so a later one stays unread. null when there are none. */
  newestId: number | null;
  categories: Partial<Record<NotificationCategory, number>>;
  health: { passed: number; run: number; skipped: number; /** null without `settings`. */ failed: string[] | null };
};

const count = (v: unknown): number | null => {
  const n = typeof v === "number" || typeof v === "string" ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
};

export function notificationOverviewFromJson(json: unknown): NotificationOverview | null {
  const j = json as Record<string, unknown> | null;
  const h = j?.health as Record<string, unknown> | null | undefined;
  const [unread, total, today] = [count(j?.unread), count(j?.total), count(j?.today)];
  const [passed, run, skipped] = [count(h?.passed), count(h?.run), count(h?.skipped)];
  if (unread === null || total === null || today === null || passed === null || run === null || skipped === null) return null;
  const categories: NotificationOverview["categories"] = {};
  for (const c of NOTIFICATION_CATEGORIES) {
    const n = count((j?.categories as Record<string, unknown> | null)?.[c]);
    if (n !== null) categories[c] = n;
  }
  return {
    unread, total, today, categories,
    newestId: count(j?.newest_id),
    health: { passed, run, skipped, failed: Array.isArray(h?.failed) ? h.failed.filter((f) => typeof f === "string") : null },
  };
}

/** Rounded down, so it says 100% only when every check passed. */
export function healthPercent(h: NotificationOverview["health"]): number {
  return h.run > 0 ? Math.floor((h.passed / h.run) * 100) : 0;
}

export type NotificationPreferences = Record<Exclude<NotificationCategory, "security">, boolean>;

export function isPreferences(v: unknown): v is NotificationPreferences {
  const p = v as Record<string, unknown> | null;
  return !!p && (["system", "payments", "workers", "customers", "support"] as const).every((k) => typeof p[k] === "boolean");
}

/* In words -------------------------------------------------------------------- */

export type NotificationWords = {
  title: string;
  /** One line, for the list and the bell. */
  text: string;
  /** A sentence or two, for the details. */
  detail: string;
  /** null when the record is gone or this role may not open it. */
  action: { label: string; href: string } | null;
};

export function describeNotification(n: AdminNotification, access: Access): NotificationWords {
  const e = n.event;
  const worker = e.worker?.name ?? ADMIN_TEXT.activity.deletedWorker;
  const person = e.profile ? e.profile.name || ADMIN_TEXT.activity.unnamed : ADMIN_TEXT.activity.deletedAccount;
  const role = (r: string | null) => ADMIN_TEXT.roles[r ?? "customer"] ?? r ?? "";
  const jobs = ADMIN_TEXT.dashboard.failedJobs.kind as Record<string, string>;
  const words = {
    worker,
    profession: e.worker?.profession ?? "",
    person,
    actor: activityActor(e).name,
    amount: e.amountSantim === null ? "" : formatEtb(e.amountSantim),
    reference: n.reference ?? "",
    job: (e.job && (jobs[e.job] ?? e.job)) || ADMIN_TEXT.activity.system,
    provider: e.provider ?? "",
    providerState: e.providerState ? ADMIN_TEXT.activity.providerStates[e.providerState] : "",
    tried: e.action ? ADMIN_TEXT.activity.actions[e.action] : "",
    fromRole: role(e.oldRole),
    toRole: role(e.role),
    changed: e.changed.join(", "),
    kept: !e.revokedAccess,
    ticket: e.ticket === null ? "" : ticketCode(e.ticket),
    topic: (SUPPORT_TEXT.categories as Record<string, string>)[e.category ?? ""] ?? "",
  };
  const test = e.testMode && n.category === "payments" ? ` (${ADMIN_TEXT.activity.testMode})` : "";
  return {
    title: t.titles[e.kind] ?? e.kind,
    text: (t.texts[e.kind]?.(words) ?? "") + test,
    detail: t.details[e.kind]?.(words) ?? "",
    action: actionFor(n, access),
  };
}

function actionFor(n: AdminNotification, access: Access): NotificationWords["action"] {
  const e = n.event;
  if (!mayUse(access, n.category)) return null;
  const settings = (tab: string) => ({ label: t.actions.settings, href: ROUTES.adminSettingsTab(tab) });
  switch (n.category) {
    case "workers":
      if (!e.worker) return null;
      return e.kind === "worker_created" || e.kind === "worker_status_changed"
        ? { label: t.actions.review, href: ROUTES.adminWorkerReview(e.worker.id) }
        : { label: t.actions.worker, href: ROUTES.adminWorker(e.worker.id) };
    case "payments":
      if (e.kind === "payment_provider_changed") return settings("payments");
      return e.paymentId ? { label: t.actions.payment, href: ROUTES.adminPayment(e.paymentId) } : null;
    case "customers":
      return e.profile ? { label: t.actions.customer, href: ROUTES.adminCustomer(e.profile.id) } : null;
    case "support":
      return e.ticket === null ? null : { label: t.actions.ticket, href: ROUTES.adminTicket(e.ticket) };
    case "security":
      return { label: t.actions.security, href: ROUTES.adminAuditEvent(e.id) };
    case "system":
      return settings(
        e.kind === "job_failed" ? "system" : e.kind === "price_rules_changed" ? "pricing" : e.kind === "two_factor_required" ? "security" : "general",
      );
  }
}

/** The main button of an open notification: a worker already reviewed is only viewed. */
export function detailAction(d: NotificationDetail, access: Access): NotificationWords["action"] {
  const { action } = describeNotification(d.notification, access);
  const worker = d.notification.event.worker;
  if (action?.label === t.actions.review && worker && d.worker?.status !== "pending") {
    return { label: t.actions.worker, href: ROUTES.adminWorker(worker.id) };
  }
  return action;
}

/* The bell -------------------------------------------------------------------- */

/** Plain data, so the bell can also fetch it as JSON. */
export type BellItem = {
  id: number;
  kind: string;
  category: NotificationCategory;
  title: string;
  text: string;
  at: string;
  when: string;
};
export type BellData = { unread: number; items: BellItem[] };

export function bellItems(items: readonly AdminNotification[], access: Access, now: Date): BellItem[] {
  return items.map((n) => {
    const { title, text } = describeNotification(n, access);
    return { id: n.id, kind: n.event.kind, category: n.category, title, text, at: n.event.occurredAt, when: relativeTime(n.event.occurredAt, now) };
  });
}
