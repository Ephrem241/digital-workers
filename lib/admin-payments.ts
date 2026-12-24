/**
 * Pure helpers for the admin payment pages: filters, row mappers and the
 * refund form. No Supabase or Next.js imports, so this file can be
 * unit-tested directly.
 *
 * The rules (only paid payments can be refunded, the amount comes from the
 * payment, what "remove access" does, what counts as revenue) live in
 * supabase/migrations/0007_admin_payments_and_refunds.sql and
 * 0018_admin_transactions.sql.
 */

import { pageFromParam, type PaymentStatus } from "./account.ts";
import { searchFromParam } from "./admin.ts";
import { defaultView, daysInPeriod, parseDay, shares, type Figure, type Period } from "./admin-dashboard.ts";
import { SANTIM_PER_BIRR } from "./pricing.ts";

/** Longest refund reason and reference the database accepts. */
export const REFUND_REASON_MAX = 500;
export const REFUND_REFERENCE_MAX = 200;

export const PAYMENT_STATUS_FILTERS: readonly PaymentStatus[] = [
  "pending",
  "succeeded",
  "failed",
  "cancelled",
  "refunded",
];

/**
 * What the payment did for the customer's access:
 * unlocked (purchase recorded and live), revoked (removed with a refund),
 * none (no purchase recorded, for example a failed payment).
 */
export type PaymentAccess = "unlocked" | "revoked" | "none";

export type PaymentMode = "live" | "test";

type Person = { id: string; name: string; email: string };
type PaymentWorker = { id: string; name: string; photoKey: string | null };

export type AdminPaymentListItem = {
  id: string;
  createdAt: string;
  amountSantim: number;
  currency: string;
  status: PaymentStatus;
  mode: PaymentMode;
  provider: string;
  /** The provider's display name, or its code when it is no longer listed. */
  providerName: string;
  /** Our own "DW-..." code. */
  reference: string;
  /** The provider's id for the payment. null until it confirmed one. */
  transactionId: string | null;
  /** null when the account has been deleted. */
  customer: Person | null;
  /** null when the worker has been deleted. */
  worker: PaymentWorker | null;
  access: PaymentAccess;
  /** Why a verified payment still needs an admin (an open payments.issue), or null. */
  issue: string | null;
};

export type AdminRefund = {
  amountSantim: number;
  reason: string;
  reference: string | null;
  revokedAccess: boolean;
  /** null when the admin's account has been deleted. */
  recordedByName: string | null;
  createdAt: string;
};

export type AdminPaymentDetail = Omit<AdminPaymentListItem, "access"> & {
  /** Whether the provider is switched on, so a pending payment can be checked. */
  providerEnabled: boolean;
  workerProfession: string | null;
  updatedAt: string;
  succeededAt: string | null;
  refundedAt: string | null;
  /** The contact purchase this payment paid for, if one was recorded. */
  purchase: { id: string; createdAt: string; revokedAt: string | null } | null;
  refund: AdminRefund | null;
  /** How an admin settled the last issue. null while it is open, or without one. */
  resolution: { issue: string; note: string; byName: string | null; at: string } | null;
  /** What the provider says was paid, when it was not the price. */
  receivedSantim: number | null;
};

/** Row returned by `admin_list_payments`. */
export type AdminPaymentListRow = {
  payment_id: string;
  created_at: string;
  amount_santim: number;
  currency: string;
  status: string;
  mode: string;
  provider: string;
  provider_name: string | null;
  provider_reference: string;
  provider_transaction_id: string | null;
  customer_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  worker_id: string | null;
  worker_name: string | null;
  worker_photo_key: string | null;
  access: string;
  issue: string | null;
  total_count: number | string;
};

/** Row returned by `admin_get_payment`. */
export type AdminPaymentDetailRow = Omit<AdminPaymentListRow, "access" | "total_count"> & {
  updated_at: string;
  succeeded_at: string | null;
  refunded_at: string | null;
  received_santim: number | null;
  provider_enabled: boolean | null;
  worker_profession: string | null;
  /** Here `issue` stays after it was settled; `issue_resolved_at` says so. */
  issue_resolved_at: string | null;
  issue_note: string | null;
  issue_resolved_by_name: string | null;
  purchase_id: string | null;
  purchase_created_at: string | null;
  purchase_revoked_at: string | null;
  refund_amount_santim: number | null;
  refund_reason: string | null;
  refund_reference: string | null;
  refund_revoked_access: boolean | null;
  refund_recorded_by_name: string | null;
  refund_created_at: string | null;
};

function isPaymentStatus(value: unknown): value is PaymentStatus {
  return (PAYMENT_STATUS_FILTERS as readonly unknown[]).includes(value);
}

function isAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function paymentStatusFromParam(value: unknown): PaymentStatus | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return isPaymentStatus(raw) ? raw : null;
}

/** Only a paid payment can be refunded (the database checks this too). */
export function canRefund(status: PaymentStatus): boolean {
  return status === "succeeded";
}

/** Only a pending payment can be asked about, and only while its provider is on. */
export function canCheck(payment: Pick<AdminPaymentDetail, "status" | "providerEnabled">): boolean {
  return payment.status === "pending" && payment.providerEnabled;
}

function customerFromRow(row: Pick<AdminPaymentListRow, "customer_id" | "customer_name" | "customer_email">): Person | null {
  if (!row.customer_id) return null;
  return { id: row.customer_id, name: (row.customer_name ?? "").trim(), email: row.customer_email ?? "" };
}

function workerFromRow(row: Pick<AdminPaymentListRow, "worker_id" | "worker_name" | "worker_photo_key">): PaymentWorker | null {
  return row.worker_id && row.worker_name
    ? { id: row.worker_id, name: row.worker_name, photoKey: row.worker_photo_key ?? null }
    : null;
}

type SharedRow = Omit<AdminPaymentListRow, "access" | "issue" | "total_count">;

/** What the list and the detail page have in common. null when the row is unusable. */
function sharedFromRow(row: SharedRow): Omit<AdminPaymentListItem, "access" | "issue"> | null {
  if (!isPaymentStatus(row.status) || !isAmount(row.amount_santim)) return null;
  return {
    id: row.payment_id,
    createdAt: row.created_at,
    amountSantim: row.amount_santim,
    currency: row.currency,
    status: row.status,
    // Anything but live is shown as a test, so it is never taken for real money.
    mode: row.mode === "live" ? "live" : "test",
    provider: row.provider,
    providerName: row.provider_name || row.provider,
    reference: row.provider_reference,
    transactionId: row.provider_transaction_id,
    customer: customerFromRow(row),
    worker: workerFromRow(row),
  };
}

/** Map a list row. Rows with an unknown status or a bad amount are dropped. */
export function paymentListItemFromRow(row: AdminPaymentListRow): AdminPaymentListItem | null {
  const shared = sharedFromRow(row);
  if (!shared) return null;
  const access: PaymentAccess = row.access === "unlocked" || row.access === "revoked" ? row.access : "none";
  return { ...shared, access, issue: row.issue ?? null };
}

/** Map the detail row. null when the row is unusable. */
export function paymentDetailFromRow(row: AdminPaymentDetailRow): AdminPaymentDetail | null {
  const shared = sharedFromRow(row);
  if (!shared) return null;
  const refund: AdminRefund | null =
    row.refund_created_at && isAmount(row.refund_amount_santim)
      ? {
          amountSantim: row.refund_amount_santim,
          reason: row.refund_reason ?? "",
          reference: row.refund_reference,
          revokedAccess: row.refund_revoked_access === true,
          recordedByName: row.refund_recorded_by_name,
          createdAt: row.refund_created_at,
        }
      : null;
  return {
    ...shared,
    providerEnabled: row.provider_enabled === true,
    workerProfession: row.worker_profession,
    updatedAt: row.updated_at,
    succeededAt: row.succeeded_at,
    refundedAt: row.refunded_at,
    purchase:
      row.purchase_id && row.purchase_created_at
        ? { id: row.purchase_id, createdAt: row.purchase_created_at, revokedAt: row.purchase_revoked_at }
        : null,
    refund,
    // A refund settles the issue too.
    issue: row.status === "refunded" || row.issue_resolved_at ? null : (row.issue ?? null),
    resolution:
      row.issue && row.issue_resolved_at
        ? { issue: row.issue, note: row.issue_note ?? "", byName: row.issue_resolved_by_name, at: row.issue_resolved_at }
        : null,
    receivedSantim: row.received_santim != null && row.received_santim !== row.amount_santim ? row.received_santim : null,
  };
}

export type RefundFormValues = { reason: string; reference: string; revokeAccess: boolean };
export type RefundFieldError = "required" | "tooLong";

/**
 * Read the refund form. The reason is required; the reference is optional.
 * The admin must tick that the money has been returned, because recording a
 * refund here sends no money. "Remove access" is off unless ticked.
 * The amount is never read: the database takes it from the payment.
 */
export function readRefundForm(form: { get(name: string): unknown }):
  | { ok: true; value: { reason: string; reference: string | null; revokeAccess: boolean } }
  | {
      ok: false;
      errors: Partial<Record<"reason" | "reference" | "confirm", RefundFieldError>>;
      values: RefundFormValues;
    } {
  const text = (name: string) => {
    const raw = form.get(name);
    return (typeof raw === "string" ? raw : "").trim().replace(/\s+/g, " ");
  };
  const reason = text("reason");
  const reference = text("reference");
  const revokeAccess = form.get("revokeAccess") === "on";
  const confirmed = form.get("confirmReturned") === "on";

  const errors: Partial<Record<"reason" | "reference" | "confirm", RefundFieldError>> = {};
  if (!reason) errors.reason = "required";
  else if (reason.length > REFUND_REASON_MAX) errors.reason = "tooLong";
  if (reference.length > REFUND_REFERENCE_MAX) errors.reference = "tooLong";
  if (!confirmed) errors.confirm = "required";

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, values: { reason, reference, revokeAccess } };
  }
  return { ok: true, value: { reason, reference: reference || null, revokeAccess } };
}

/** Name to show for a payment's customer. */
export function paymentCustomerName(customer: Person | null, unnamed: string, deleted: string): string {
  if (!customer) return deleted;
  return customer.name || customer.email || unnamed;
}

/* ------------------------------------------------------------------------- */
/* Filters and URLs of the transactions page                                 */
/* ------------------------------------------------------------------------- */

/** Problems to look for. What each one means is decided in private.find_payments (0018). */
export const PAYMENT_CHECKS = ["needs_review", "stuck", "no_access"] as const;
export type PaymentCheck = (typeof PAYMENT_CHECKS)[number];

export const PAYMENT_SORTS = ["recent", "oldest", "amount_high", "amount_low"] as const;
export type PaymentSort = (typeof PAYMENT_SORTS)[number];

export type PaymentFilters = {
  search: string;
  status: PaymentStatus | null;
  /** A provider code. The database compares it, so an unknown one finds nothing. */
  provider: string | null;
  check: PaymentCheck | null;
  /** The table's own dates, apart from the page's period. */
  since: string | null;
  until: string | null;
  sort: PaymentSort;
  page: number;
  /** The payment shown in the panel beside the table. */
  selected: string | null;
};

type RawParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Read the table's filters from the URL or a form. Anything invalid is left out. */
export function readPaymentFilters(raw: RawParams): PaymentFilters {
  let since = parseDay(first(raw.since));
  let until = parseDay(first(raw.until));
  if (since && until && since > until) [since, until] = [until, since];
  const provider = first(raw.provider) ?? "";
  const selected = first(raw.payment) ?? "";
  return {
    search: searchFromParam(raw.q),
    status: paymentStatusFromParam(raw.status),
    provider: /^[a-z0-9_-]{1,40}$/.test(provider) ? provider : null,
    check: PAYMENT_CHECKS.find((c) => c === first(raw.check)) ?? null,
    since,
    until,
    sort: PAYMENT_SORTS.find((s) => s === first(raw.sort)) ?? "recent",
    page: pageFromParam(raw.page),
    selected: UUID.test(selected) ? selected : null,
  };
}

/** Is the table showing less than everything? Sorting and paging do not count. */
export function hasPaymentFilters(f: PaymentFilters): boolean {
  return Boolean(f.search || f.status || f.provider || f.check || f.since || f.until);
}

/** The filters as URL parameters, without the defaults. */
export function paymentFilterParams(f: PaymentFilters): Record<string, string> {
  return {
    ...(f.search && { q: f.search }),
    ...(f.status && { status: f.status }),
    ...(f.provider && { provider: f.provider }),
    ...(f.check && { check: f.check }),
    ...(f.since && { since: f.since }),
    ...(f.until && { until: f.until }),
    ...(f.sort !== "recent" && { sort: f.sort }),
    ...(f.page > 1 && { page: String(f.page) }),
    ...(f.selected && { payment: f.selected }),
  };
}

/** The page's period as URL parameters, without the defaults. */
export function periodParams(p: Period): Record<string, string> {
  return {
    ...(p.range !== "30d" && { range: p.range }),
    ...(p.range === "custom" && { from: p.from, to: p.to }),
    ...(p.view !== defaultView(daysInPeriod(p.from, p.to)) && { view: p.view }),
  };
}

/**
 * Link to the page with some filters changed. The period stays. A new filter
 * or sort starts at page 1, and a new page closes the chosen payment.
 */
export function paymentsHref(
  path: string,
  period: Period,
  filters: PaymentFilters,
  changes: Partial<PaymentFilters> = {},
): string {
  const onlySelected = Object.keys(changes).every((k) => k === "selected");
  const next = { ...filters, ...(onlySelected ? {} : { page: 1, selected: null }), ...changes };
  const q = new URLSearchParams({ ...periodParams(period), ...paymentFilterParams(next) }).toString();
  return q ? `${path}?${q}` : path;
}

/* ------------------------------------------------------------------------- */
/* Figures and trends                                                        */
/* ------------------------------------------------------------------------- */

type FinishedCounts = { successful: number; failed: number; cancelled: number };

export type PaymentPoint = FinishedCounts & {
  date: string;
  /** In santim. */
  revenue: number;
  transactions: number;
};

export type PaymentAnalytics = {
  /** In santim. */
  revenue: Figure;
  counts: FinishedCounts & {
    transactions: number;
    previousTransactions: number;
    /** Of the successful ones, how many were refunded later. */
    refunded: number;
    pending: number;
  };
  /** Payments of any date that need a person, by reason. */
  attention: Record<PaymentCheck, number>;
  providers: { code: string; name: string; enabled: boolean; mode: PaymentMode; successful: number; revenue: number }[];
  series: PaymentPoint[];
};

/** A share of the finished payments, 0 to 100, or null when none finished. */
function shareOfFinished(part: number, c: FinishedCounts): number | null {
  const finished = c.successful + c.failed + c.cancelled;
  return finished > 0 ? (part / finished) * 100 : null;
}

/** Successful out of finished. Pending payments have no result yet, so they are left out. */
export const successRate = (c: FinishedCounts) => shareOfFinished(c.successful, c);
export const failureRate = (c: FinishedCounts) => shareOfFinished(c.failed, c);

/**
 * "97.4%", or "–" when there is nothing to measure. Never rounds up to 100%
 * or down to 0%: one failure among thousands is still a failure.
 */
export function formatPercent(value: number | null): string {
  if (value === null) return "–";
  let n = Math.round(value * 10) / 10;
  if (n === 100 && value < 100) n = 99.9;
  if (n === 0 && value > 0) n = 0.1;
  return `${n}%`;
}

export type ProviderShare = PaymentAnalytics["providers"][number] & { percent: number };

/** Providers with their share of the successful payments. Shares add up to 100, or are all 0. */
export function providerShares(providers: PaymentAnalytics["providers"]): ProviderShare[] {
  const tenths = shares(providers.map((p) => p.successful), 1000);
  return providers.map((p, i) => ({ ...p, percent: tenths[i] / 10 }));
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter((x): x is Json => obj(x) !== null) : []);
const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** Thrown for a figure that is not a whole number, so the page shows an error, not a wrong total. */
class BadFigure extends Error {}
function whole(v: unknown): number {
  const n = typeof v === "number" || (typeof v === "string" && v !== "") ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n < 0) throw new BadFigure();
  return n;
}

/** Map `admin_payment_analytics`. null when any part is missing or not a figure. */
export function paymentAnalyticsFromJson(json: unknown): PaymentAnalytics | null {
  const o = obj(json);
  const revenue = obj(o?.revenue);
  const c = obj(o?.counts);
  const attention = obj(o?.attention);
  if (!o || !revenue || !c || !attention || !Array.isArray(o.providers) || !Array.isArray(o.series)) return null;
  const finished = (x: Json) => ({ successful: whole(x.successful), failed: whole(x.failed), cancelled: whole(x.cancelled) });
  try {
    return {
      revenue: { total: whole(revenue.total), current: whole(revenue.current), previous: whole(revenue.previous) },
      counts: {
        ...finished(c),
        transactions: whole(c.transactions),
        previousTransactions: whole(c.previous_transactions),
        refunded: whole(c.refunded),
        pending: whole(c.pending),
      },
      attention: {
        needs_review: whole(attention.needs_review),
        stuck: whole(attention.stuck),
        no_access: whole(attention.no_access),
      },
      providers: list(o.providers).map((p) => ({
        code: text(p.code) ?? "",
        name: text(p.name) ?? text(p.code) ?? "",
        enabled: p.enabled === true,
        mode: p.mode === "live" ? "live" : "test",
        successful: whole(p.successful),
        revenue: whole(p.revenue),
      })),
      series: list(o.series).map((p) => ({
        ...finished(p),
        date: text(p.date) ?? "",
        revenue: whole(p.revenue),
        transactions: whole(p.transactions),
      })),
    };
  } catch (error) {
    if (error instanceof BadFigure) return null;
    throw error;
  }
}

export type PaymentProvider = { code: string; name: string };

/** Map `admin_list_payment_providers` for the filter. */
export function paymentProvidersFromRows(rows: unknown): PaymentProvider[] {
  return list(rows).flatMap((r) => {
    const code = text(r.code);
    return code ? [{ code, name: text(r.name) ?? code }] : [];
  });
}

/* ------------------------------------------------------------------------- */
/* History of one payment                                                    */
/* ------------------------------------------------------------------------- */

export type PaymentChange = {
  id: number;
  at: string;
  /** An audit event kind, for example "payment_confirmed". */
  kind: string;
  oldStatus: string | null;
  status: string | null;
  issue: string | null;
  /** null when no signed-in person did it (the provider or a scheduled check). */
  actor: { name: string; role: string | null } | null;
};

export type ProviderEvent = {
  id: number;
  eventId: string;
  /** The provider told us, or we asked. */
  source: "webhook" | "check";
  type: string | null;
  /** null while it is being processed. */
  outcome: string | null;
  errorCode: string | null;
  deliveries: number;
  receivedAt: string;
};

export type PaymentHistory = { changes: PaymentChange[]; events: ProviderEvent[] };

/** Map `admin_payment_history`. null when it is not a history. */
export function paymentHistoryFromJson(json: unknown): PaymentHistory | null {
  const o = obj(json);
  if (!o || !Array.isArray(o.changes) || !Array.isArray(o.events)) return null;
  return {
    changes: list(o.changes).map((c) => {
      const d = obj(c.details) ?? {};
      return {
        id: Number(c.id),
        at: text(c.occurred_at) ?? "",
        kind: text(c.kind) ?? "",
        oldStatus: text(d.old_status),
        status: text(d.status),
        issue: text(d.issue),
        actor: text(c.actor_name) || text(c.actor_role) ? { name: text(c.actor_name) ?? "", role: text(c.actor_role) } : null,
      };
    }),
    events: list(o.events).map((e) => ({
      id: Number(e.id),
      eventId: text(e.event_id) ?? "",
      source: e.source === "check" ? "check" : "webhook",
      type: text(e.event_type),
      outcome: text(e.outcome),
      errorCode: text(e.error_code),
      deliveries: Math.max(1, Number(e.deliveries) || 1),
      receivedAt: text(e.received_at) ?? "",
    })),
  };
}

/* ------------------------------------------------------------------------- */
/* Settling an issue                                                         */
/* ------------------------------------------------------------------------- */

/** Longest note the database accepts. */
export const ISSUE_NOTE_MAX = 500;

export function readIssueNote(form: { get(name: string): unknown }):
  | { ok: true; note: string }
  | { ok: false; error: RefundFieldError; note: string } {
  const raw = form.get("note");
  const note = (typeof raw === "string" ? raw : "").trim().replace(/\s+/g, " ");
  if (!note) return { ok: false, error: "required", note };
  if (note.length > ISSUE_NOTE_MAX) return { ok: false, error: "tooLong", note };
  return { ok: true, note };
}

/* ------------------------------------------------------------------------- */
/* Dates and export                                                          */
/* ------------------------------------------------------------------------- */

const inEthiopia = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Africa/Addis_Ababa" });
const DAY = inEthiopia({ day: "2-digit", month: "short", year: "numeric" });
const TIME = inEthiopia({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "10 Dec 2026" and "14:32", in Ethiopian time. Empty for a bad date. */
export function dayAndTime(iso: string): { day: string; time: string } {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? { day: "", time: "" } : { day: DAY.format(ms), time: TIME.format(ms) };
}

/** "10 Dec 2026, 14:32". */
export function formatDateTime(iso: string): string {
  const { day, time } = dayAndTime(iso);
  return day && `${day}, ${time}`;
}

const decimal = (v: unknown) => (typeof v === "number" ? (v / SANTIM_PER_BIRR).toFixed(2) : "");
const dateTime = (v: unknown) => (typeof v === "string" ? formatDateTime(v) : "");
const plain = (v: unknown) => (typeof v === "string" ? v : "");

/** The columns of the CSV export, in order. No emails and no phone numbers. */
export const EXPORT_COLUMNS = [
  ["created_at", dateTime],
  ["provider_reference", plain],
  ["provider_transaction_id", plain],
  ["customer_name", plain],
  ["worker_name", plain],
  ["amount_santim", decimal],
  ["received_santim", decimal],
  ["currency", plain],
  ["provider", plain],
  ["mode", plain],
  ["status", plain],
  ["succeeded_at", dateTime],
  ["refunded_at", dateTime],
] as const satisfies readonly (readonly [string, (v: unknown) => string])[];
export type ExportColumn = (typeof EXPORT_COLUMNS)[number][0];

/** The rows of `admin_export_payments` as text cells. null when it is not a list. */
export function exportCells(json: unknown): string[][] | null {
  if (!Array.isArray(json)) return null;
  return list(json).map((row) => EXPORT_COLUMNS.map(([key, format]) => format(row[key])));
}
