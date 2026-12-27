/**
 * Pure helpers for support tickets (spec 0019): filters, addresses, mapping
 * answers of the database and the status changes an admin is offered. No
 * Supabase or Next.js imports, so this file can be unit-tested directly.
 *
 * Who may see or change a ticket is decided in Postgres (migration 0024).
 */

import { can, type AdminAccess } from "./admin-access.ts";
import { percentChange } from "./admin-dashboard.ts";
import { SUPPORT_TEXT } from "./constants.ts";

export const TICKET_CATEGORIES = ["payment", "contact_unlock", "refund", "worker_complaint", "account", "technical", "general"] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];
/** The tickets a Finance Admin may handle, as in private.can_handle_ticket. */
export const MONEY_CATEGORIES: readonly TicketCategory[] = ["payment", "contact_unlock", "refund"];

export const TICKET_PRIORITIES = ["high", "medium", "low"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = ["open", "in_progress", "pending_customer", "resolved", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKETS_PAGE_SIZE = 7;
export const MY_TICKETS_PAGE_SIZE = 10;
/** The database counts at most this many for one list. */
export const TICKETS_MAX_TOTAL = 10_000;

/** The database has the same limits. */
export const SUBJECT_MIN = 3;
export const SUBJECT_MAX = 120;
export const MESSAGE_MAX = 4000;
export const NOTE_MAX = 2000;
export const TICKET_SEARCH_MAX = 80;
export const MAX_FILES = 3;
export const FILE_MAX_BYTES = 5 * 1024 * 1024;
/** Longest side of a picture, larger than a worker photo so receipts stay readable. */
export const FILE_MAX_SIDE = 2000;

export const asCategory = (v: unknown): TicketCategory | null => TICKET_CATEGORIES.find((c) => c === v) ?? null;
export const asPriority = (v: unknown): TicketPriority | null => TICKET_PRIORITIES.find((p) => p === v) ?? null;
export const asStatus = (v: unknown): TicketStatus | null => TICKET_STATUSES.find((s) => s === v) ?? null;

export const isFinished = (s: TicketStatus) => s === "resolved" || s === "closed";

/** "#TK-00142" */
export function ticketCode(id: number): string {
  return SUPPORT_TEXT.code(`TK-${String(id).padStart(5, "0")}`);
}

type RawParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Ticket numbers are whole numbers from the database. */
export function ticketIdFromParam(raw: string | string[] | undefined): number | null {
  const v = one(raw) ?? "";
  return /^[1-9]\d{0,14}$/.test(v) ? Number(v) : null;
}

export const isTicketId = (id: unknown): id is number => Number.isSafeInteger(id) && (id as number) > 0;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Ids of the files to send with a message, or null when they cannot be right. */
export function readFileIds(v: unknown): string[] | null {
  return Array.isArray(v) && v.length <= MAX_FILES && v.every(isUuid) ? v : null;
}

/** Text as the database will store it, or null when it is too short or too long. */
export function readText(v: unknown, min: number, max: number): string | null {
  if (typeof v !== "string") return null;
  const text = v.replaceAll("\r\n", "\n").trim();
  // Counted in characters, as Postgres does, not in UTF-16 units.
  const length = [...text].length;
  return length >= min && length <= max ? text : null;
}

/* Files --------------------------------------------------------------------- */

/** What to do with a chosen file: pictures are drawn again, a PDF is sent as it is. */
export function fileKind(file: { type: string; size: number }): "image" | "pdf" | "type" | "size" {
  if (file.type === "application/pdf") return file.size > FILE_MAX_BYTES ? "size" : "pdf";
  // A large photo becomes small when it is drawn again, so its own size does not matter.
  return ["image/jpeg", "image/png", "image/webp"].includes(file.type) ? "image" : "type";
}

/* The admin list ------------------------------------------------------------ */

/** A status, or a group of them. "finished" is Resolved and Closed. */
export const TICKET_STATES = [...TICKET_STATUSES, "unfinished", "finished"] as const;
export type TicketState = (typeof TICKET_STATES)[number];

export type TicketFilters = {
  q: string;
  state: TicketState | null;
  category: TicketCategory | null;
  priority: TicketPriority | null;
  /** "me", "none" or an admin's id. */
  assignee: string | null;
  /** null: newest first. */
  sort: "oldest" | null;
};

export const NO_TICKET_FILTERS: TicketFilters = { q: "", state: null, category: null, priority: null, assignee: null, sort: null };

export function readTicketFilters(raw: RawParams): TicketFilters {
  const assignee = one(raw.assignee) ?? "";
  return {
    q: (one(raw.q) ?? "").trim().slice(0, TICKET_SEARCH_MAX),
    state: TICKET_STATES.find((s) => s === one(raw.state)) ?? null,
    category: asCategory(one(raw.category)),
    priority: asPriority(one(raw.priority)),
    assignee: /^(me|none|user_[A-Za-z0-9]{1,60})$/.test(assignee) ? assignee : null,
    sort: one(raw.sort) === "oldest" ? "oldest" : null,
  };
}

export function ticketsHref(path: string, f: TicketFilters, { page = 1, ticket = null }: { page?: number; ticket?: number | null } = {}): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(f)) if (value) q.set(key, value);
  if (page > 1) q.set("page", String(page));
  if (ticket !== null) q.set("ticket", String(ticket));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export function isNarrowed(f: TicketFilters): boolean {
  return Boolean(f.q || f.state || f.category || f.priority || f.assignee);
}

/** Arguments of `admin_list_tickets`, without the page. */
export function ticketArgs(f: TicketFilters) {
  return {
    p_search: f.q || null,
    p_state: f.state,
    p_category: f.category,
    p_priority: f.priority,
    p_assignee: f.assignee,
    p_sort: f.sort ?? "newest",
  };
}

export type TicketTab = { key: keyof typeof SUPPORT_TEXT.admin.tabs; count: number | null; filters: TicketFilters; current: boolean };

/** The tabs set the status, or for Complaints the category, and keep the other filters. */
export function ticketTabs(f: TicketFilters, o: SupportOverview | null, access: Pick<AdminAccess, "permissions">): TicketTab[] {
  const plain = f.category === "worker_complaint" ? { ...f, category: null } : f;
  const byState = (key: TicketTab["key"], state: TicketState | null, count: number | null): TicketTab => ({
    key,
    count,
    filters: { ...plain, state },
    current: f.state === state && (state !== null || f.category !== "worker_complaint"),
  });
  return [
    byState("all", null, o?.total ?? null),
    byState("open", "open", o?.open ?? null),
    byState("in_progress", "in_progress", o?.inProgress ?? null),
    byState("pending", "pending_customer", o?.pending ?? null),
    byState("finished", "finished", o?.finished ?? null),
    ...(can(access, "customers")
      ? [
          {
            key: "complaints" as const,
            count: o?.complaints ?? null,
            filters: { ...f, state: null, category: "worker_complaint" as const },
            current: f.state === null && f.category === "worker_complaint",
          },
        ]
      : []),
  ];
}

/** The categories this admin can have in the list. */
export function handledCategories(access: Pick<AdminAccess, "permissions">): readonly TicketCategory[] {
  return can(access, "customers") ? TICKET_CATEGORIES : can(access, "finance") ? MONEY_CATEGORIES : [];
}

/** May open the Support page at all. */
export function mayUseSupport(access: Pick<AdminAccess, "permissions">): boolean {
  return handledCategories(access).length > 0;
}

/* Answers of the database --------------------------------------------------- */

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.map(obj).filter((o) => o !== null) : []);
const count = (v: unknown): number | null => {
  const n = typeof v === "number" || (typeof v === "string" && v !== "") ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
};

export type SupportOverview = {
  total: number;
  open: number;
  inProgress: number;
  pending: number;
  finished: number;
  high: number;
  /** null for finance, who cannot see them. */
  complaints: number | null;
  /** Change in percent against the 30 days before. null when there is nothing to compare with. */
  createdChange: number | null;
  finishedChange: number | null;
  admins: { id: string; name: string }[];
};

export function supportOverviewFromJson(json: unknown): SupportOverview | null {
  const j = obj(json);
  if (!j) return null;
  const n = (key: string) => count(j[key]);
  const [total, open, inProgress, pending, finished, high] = [n("total"), n("open"), n("in_progress"), n("pending_customer"), n("finished"), n("high")];
  if (total === null || open === null || inProgress === null || pending === null || finished === null || high === null) return null;
  return {
    total, open, inProgress, pending, finished, high,
    complaints: n("complaints"),
    createdChange: percentChange(n("created_now") ?? 0, n("created_before") ?? 0),
    finishedChange: percentChange(n("finished_now") ?? 0, n("finished_before") ?? 0),
    admins: list(j.admins).flatMap((a) => (text(a.id) ? [{ id: String(a.id), name: text(a.name) ?? "" }] : [])),
  };
}

export type TicketListItem = {
  id: number;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: string;
  customerName: string;
  customerImage: string | null;
  assigneeName: string | null;
  unread: boolean;
};

export type TicketListRow = {
  id: number | string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  created_at: string;
  customer_name: string | null;
  customer_image_url: string | null;
  assignee_name: string | null;
  unread: boolean;
  total_count: number;
};

/** null for a value this version does not know, so the row is skipped, not shown wrongly. */
export function ticketFromRow(row: TicketListRow): TicketListItem | null {
  const [category, priority, status] = [asCategory(row.category), asPriority(row.priority), asStatus(row.status)];
  if (!category || !priority || !status) return null;
  return {
    id: Number(row.id),
    subject: row.subject,
    category,
    priority,
    status,
    createdAt: row.created_at,
    customerName: row.customer_name ?? "",
    customerImage: row.customer_image_url,
    assigneeName: row.assignee_name,
    unread: row.unread === true,
  };
}

export type TicketFile = { id: string; name: string; type: string; size: number };
export type TicketMessage = {
  id: number;
  side: "customer" | "support";
  body: string;
  createdAt: string;
  /** The admin who wrote it. Only in the admin's version. */
  author: string | null;
  files: TicketFile[];
};

function messagesFrom(v: unknown): TicketMessage[] {
  return list(v).map((m) => ({
    id: Number(m.id),
    side: m.side === "support" ? "support" : "customer",
    body: text(m.body) ?? "",
    createdAt: text(m.created_at) ?? "",
    author: text(m.author),
    files: list(m.files).map((f) => ({ id: String(f.id), name: text(f.name) ?? "", type: text(f.type) ?? "", size: count(f.size) ?? 0 })),
  }));
}

export type AdminTicket = {
  id: number;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: string;
  reopenedCount: number;
  canReopen: boolean;
  /** The admin who opened it for the customer. */
  openedBy: string | null;
  /** id and phone are null without the `customers` permission. */
  customer: { id: string | null; name: string; email: string | null; phone: string | null; image: string | null };
  assignee: { id: string; name: string } | null;
  worker: { id: string; name: string } | null;
  paymentLinked: boolean;
  /** null without the `finance` permission, or when none is linked. */
  payment: {
    id: string;
    amountSantim: number;
    status: string;
    test: boolean;
    reference: string | null;
    createdAt: string;
    workerName: string | null;
    issue: string | null;
    refundedAt: string | null;
    hasContact: boolean;
  } | null;
  /** The newest message the customer has read. */
  customerRead: number;
  messageCount: number;
  messages: TicketMessage[];
  notes: { id: number; body: string; createdAt: string; author: string | null }[];
};

export function adminTicketFromJson(json: unknown): AdminTicket | null {
  const j = obj(json);
  const [category, priority, status] = [asCategory(j?.category), asPriority(j?.priority), asStatus(j?.status)];
  const id = count(j?.id);
  if (!j || !id || !category || !priority || !status) return null;
  const [c, a, w, p] = [obj(j.customer), obj(j.assignee), obj(j.worker), obj(j.payment)];
  const messages = messagesFrom(j.messages);
  return {
    id, category, priority, status,
    subject: text(j.subject) ?? "",
    createdAt: text(j.created_at) ?? "",
    reopenedCount: count(j.reopened_count) ?? 0,
    canReopen: j.can_reopen === true,
    openedBy: text(j.opened_by_admin),
    customer: { id: text(c?.id), name: text(c?.name) ?? "", email: text(c?.email), phone: text(c?.phone), image: text(c?.image_url) },
    assignee: a && { id: String(a.id), name: text(a.name) ?? "" },
    worker: w && { id: String(w.id), name: text(w.name) ?? "" },
    paymentLinked: j.payment_linked === true,
    payment: p && {
      id: String(p.id),
      amountSantim: count(p.amount_santim) ?? 0,
      status: text(p.status) ?? "",
      test: p.mode === "test",
      reference: text(p.reference),
      createdAt: text(p.created_at) ?? "",
      workerName: text(p.worker_name),
      issue: text(p.issue),
      refundedAt: text(p.refunded_at),
      hasContact: p.has_contact === true,
    },
    customerRead: count(j.customer_read) ?? 0,
    messageCount: count(j.message_count) ?? messages.length,
    messages,
    notes: list(j.notes).map((n) => ({ id: Number(n.id), body: text(n.body) ?? "", createdAt: text(n.created_at) ?? "", author: text(n.author) })),
  };
}

export type TicketHandler = { id: string; name: string; role: string };
export type TicketPayment = { id: string; createdAt: string; amountSantim: number; status: string; workerName: string | null };

/** Only the newest of our replies the customer has read says "Seen". */
export function seenMessageId(t: Pick<AdminTicket, "messages" | "customerRead">): number | null {
  return t.messages.findLast((m) => m.side === "support" && m.id <= t.customerRead)?.id ?? null;
}

/**
 * The statuses an admin can choose from here, the current one first. Resolve,
 * Close and Reopen have buttons, so the list holds only the others.
 */
export function statusChoices(status: TicketStatus): TicketStatus[] {
  switch (status) {
    case "open":
      return ["open", "in_progress", "pending_customer"];
    case "in_progress":
      return ["in_progress", "pending_customer"];
    case "pending_customer":
      return ["pending_customer", "open", "in_progress"];
    default:
      return [status];
  }
}

/** Where Reopen moves a finished ticket. */
export function reopenStatus(t: Pick<AdminTicket, "status" | "assignee">): TicketStatus {
  return t.status === "resolved" && t.assignee ? "in_progress" : "open";
}

/* The customer's own tickets ------------------------------------------------- */

export type MyTicket = {
  id: number;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  createdAt: string;
  unread: boolean;
};

export type MyTicketRow = {
  id: number | string;
  subject: string;
  category: string;
  status: string;
  created_at: string;
  unread: boolean;
  total_count: number;
};

export function myTicketFromRow(row: MyTicketRow): MyTicket | null {
  const [category, status] = [asCategory(row.category), asStatus(row.status)];
  if (!category || !status) return null;
  return { id: Number(row.id), subject: row.subject, category, status, createdAt: row.created_at, unread: row.unread === true };
}

export type MyTicketDetail = Omit<MyTicket, "unread"> & {
  /** Our team opened it for the customer. */
  bySupport: boolean;
  canReply: boolean;
  /** Until when a reply opens a resolved ticket again. */
  replyUntil: string | null;
  paymentId: string | null;
  workerName: string | null;
  messageCount: number;
  messages: TicketMessage[];
};

export function myTicketFromJson(json: unknown): MyTicketDetail | null {
  const j = obj(json);
  const [category, status, id] = [asCategory(j?.category), asStatus(j?.status), count(j?.id)];
  if (!j || !id || !category || !status) return null;
  // The database never sends an admin's name here; this makes sure none is shown.
  const messages = messagesFrom(j.messages).map((m) => ({ ...m, author: null }));
  return {
    id, category, status,
    subject: text(j.subject) ?? "",
    createdAt: text(j.created_at) ?? "",
    bySupport: j.by_support === true,
    canReply: j.can_reply === true,
    replyUntil: text(j.reply_until),
    paymentId: text(j.payment_id),
    workerName: text(j.worker_name),
    messageCount: count(j.message_count) ?? messages.length,
    messages,
  };
}

/** Which record the form asks for with this category. */
export function subjectOf(category: TicketCategory | null): "payment" | "worker" | null {
  if (category === "worker_complaint") return "worker";
  return category && MONEY_CATEGORIES.includes(category) ? "payment" : null;
}

type CustomerErrorKey = keyof typeof SUPPORT_TEXT.customer.errors;

/** The database's error code as a message for the customer. */
export function customerError(code: string | undefined): CustomerErrorKey {
  switch (code) {
    case "42501":
      return "signedOut";
    case "PT429":
      return "limit";
    case "P0002":
      return "notFound";
    case "22023":
      return "invalid";
    case "DW004":
      return "adminAccount";
    case "DW029":
      return "closed";
    case "DW030":
      return "files";
    case "DW032":
      return "tooMany";
    case "DW033":
      return "notYours";
    default:
      return "generic";
  }
}

/* What the forms send -------------------------------------------------------- */

export type ReplyInput = {
  ticketId: number;
  body: string;
  /** Made by the browser once per message, so a double click sends one. */
  key: string;
  /** Uploaded and checked files. */
  files: string[];
};

export type NewTicketInput = {
  category: string;
  subject: string;
  body: string;
  key: string;
  files: string[];
  /** The payment or the worker it is about. */
  recordId: string;
};

export type NewAdminTicketInput = Omit<NewTicketInput, "recordId"> & { customerId: string; priority: string };

export type SupportFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  field?: "category" | "subject" | "body";
};
