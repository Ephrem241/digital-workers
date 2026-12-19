/**
 * Pure helpers for Worker Management (spec 0011): list filters and links,
 * row mappers, publish requirements, status moves and bulk actions. No
 * Supabase or Next.js imports, so this file can be unit-tested directly.
 *
 * The database enforces every rule here again (migration 0015). These copies
 * only decide what to show and give clear messages.
 */

import { cleanText, isSlug } from "./text.ts";
import type { VerificationStatus } from "../types/index.ts";

/* ------------------------------------------------------------------------- */
/* List filters                                                              */
/* ------------------------------------------------------------------------- */

export const WORKER_STATUS_FILTERS = ["verified", "pending", "suspended", "rejected", "draft", "published"] as const;
export type WorkerStatusFilter = (typeof WORKER_STATUS_FILTERS)[number];
/** The tabs, in order. null is "All Workers"; "published" is a link only. */
export const WORKER_TABS = [null, "verified", "pending", "suspended", "rejected", "draft"] as const;

export const ADMIN_WORKER_SORTS = ["recent", "oldest", "name", "experience", "price-low", "price-high"] as const;
export type AdminWorkerSort = (typeof ADMIN_WORKER_SORTS)[number];
export const ADMIN_WORKER_VIEWS = ["list", "grid"] as const;
export type AdminWorkerView = (typeof ADMIN_WORKER_VIEWS)[number];

export type AdminWorkerFilters = {
  search: string;
  categorySlug: string | null;
  locationSlug: string | null;
  status: WorkerStatusFilter | null;
  sort: AdminWorkerSort;
  view: AdminWorkerView;
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function slugParam(value: string | string[] | undefined): string | null {
  const raw = one(value) ?? "";
  return raw && isSlug(raw) ? raw : null;
}

/** Filters from the query string. Unknown values fall back to the defaults. */
export function readWorkerFilters(raw: RawParams): AdminWorkerFilters {
  const page = Number(one(raw.page));
  return {
    search: cleanText(one(raw.q)).slice(0, 80),
    categorySlug: slugParam(raw.category),
    locationSlug: slugParam(raw.location),
    status: WORKER_STATUS_FILTERS.find((s) => s === one(raw.status)) ?? null,
    sort: ADMIN_WORKER_SORTS.find((s) => s === one(raw.sort)) ?? "recent",
    view: ADMIN_WORKER_VIEWS.find((v) => v === one(raw.view)) ?? "list",
    page: Number.isSafeInteger(page) && page >= 1 && page <= 100_000 ? page : 1,
  };
}

/** A link to the list. Changing anything but the page or the view goes back to page 1. */
export function workersHref(path: string, base: AdminWorkerFilters, overrides: Partial<AdminWorkerFilters> = {}): string {
  const resetsPage = Object.keys(overrides).some((k) => k !== "page" && k !== "view");
  const f = { ...base, ...(resetsPage ? { page: 1 } : {}), ...overrides };
  const q = new URLSearchParams();
  if (f.search) q.set("q", f.search);
  if (f.categorySlug) q.set("category", f.categorySlug);
  if (f.locationSlug) q.set("location", f.locationSlug);
  if (f.status) q.set("status", f.status);
  if (f.sort !== "recent") q.set("sort", f.sort);
  if (f.view !== "list") q.set("view", f.view);
  if (f.page > 1) q.set("page", String(f.page));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

/** Is anything narrowing the list? Sort, view and page do not. */
export function hasWorkerFilters(f: AdminWorkerFilters): boolean {
  return Boolean(f.search || f.categorySlug || f.locationSlug || f.status);
}

/* ------------------------------------------------------------------------- */
/* Counts, cities, history                                                   */
/* ------------------------------------------------------------------------- */

export type WorkerCounts = {
  total: number;
  verified: number;
  pending: number;
  rejected: number;
  suspended: number;
  drafts: number;
};

const count = (value: unknown): number => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
};

/** The single row of `admin_worker_counts`. */
export function workerCountsFromRow(row: Record<keyof WorkerCounts, unknown>): WorkerCounts {
  return {
    total: count(row.total),
    verified: count(row.verified),
    pending: count(row.pending),
    rejected: count(row.rejected),
    suspended: count(row.suspended),
    drafts: count(row.drafts),
  };
}

export type WorkerLocation = { slug: string; name: string };

export const WORKER_CHECKS = ["id_seen", "phone_confirmed", "references_called"] as const;
export type WorkerCheck = (typeof WORKER_CHECKS)[number];
/** Without these the database refuses to verify (DW013). */
export const REQUIRED_CHECKS: readonly WorkerCheck[] = ["id_seen", "phone_confirmed"];

export const NOTE_MAX = 500;

export type WorkerHistoryEntry = {
  id: number;
  oldStatus: VerificationStatus | null;
  newStatus: VerificationStatus;
  checks: WorkerCheck[];
  note: string | null;
  /** null when the admin's account is gone or the change was made with SQL. */
  actorName: string | null;
  createdAt: string;
};

/** Row returned by `admin_list_worker_history`. */
export type WorkerHistoryRow = {
  id: number | string;
  old_status: string | null;
  new_status: string;
  checks: string[] | null;
  note: string | null;
  actor_name: string | null;
  created_at: string;
};

export function workerHistoryFromRow(row: WorkerHistoryRow): WorkerHistoryEntry {
  return {
    id: Number(row.id),
    oldStatus: row.old_status as VerificationStatus | null,
    newStatus: row.new_status as VerificationStatus,
    checks: WORKER_CHECKS.filter((c) => row.checks?.includes(c)),
    note: row.note || null,
    actorName: row.actor_name || null,
    createdAt: row.created_at,
  };
}

/** 123 -> "DW00123". Admin only: the number never reaches a customer. */
export function workerCode(workerNumber: number): string {
  return `DW${String(workerNumber).padStart(5, "0")}`;
}

/* ------------------------------------------------------------------------- */
/* Status moves and publishing                                               */
/* ------------------------------------------------------------------------- */

export const REVIEW_DECISIONS = ["pending", "verified", "rejected"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

/** The decisions a review may take now. A suspended worker is restored first. */
export function allowedDecisions(status: VerificationStatus): ReviewDecision[] {
  return status === "suspended" ? [] : REVIEW_DECISIONS.filter((d) => d !== status);
}

export type ReviewErrorCode = "invalidChoice" | "checksRequired" | "noteRequired" | "tooLong";
export type ReviewInput = { decision: ReviewDecision; checks: WorkerCheck[]; note: string };

/** Check a decision before it is sent: verifying needs the checks, rejecting needs a note. */
export function validateReview(raw: { decision: unknown; checks: unknown; note: unknown }): {
  input: ReviewInput | null;
  errors: Partial<Record<"decision" | "checks" | "note", ReviewErrorCode>>;
} {
  const errors: Partial<Record<"decision" | "checks" | "note", ReviewErrorCode>> = {};
  const decision = REVIEW_DECISIONS.find((d) => d === raw.decision);
  if (!decision) errors.decision = "invalidChoice";
  const ticked = Array.isArray(raw.checks) ? raw.checks : [];
  // Only a verification records checks.
  const checks = decision === "verified" ? WORKER_CHECKS.filter((c) => ticked.includes(c)) : [];
  if (decision === "verified" && !REQUIRED_CHECKS.every((c) => checks.includes(c))) errors.checks = "checksRequired";
  const note = typeof raw.note === "string" ? raw.note.trim() : "";
  if (note.length > NOTE_MAX) errors.note = "tooLong";
  else if (decision === "rejected" && !note) errors.note = "noteRequired";
  if (!decision || Object.keys(errors).length > 0) return { input: null, errors };
  return { input: { decision, checks, note }, errors };
}

export const PUBLISH_ITEMS = ["phone", "bio", "skills", "languages", "consent"] as const;
export type PublishItem = (typeof PUBLISH_ITEMS)[number];

/** What a profile still needs before it can be published (DW010). */
export function missingToPublish(w: {
  phone: string | null;
  bio: string;
  skills: readonly string[];
  languages: readonly string[];
  consent: boolean;
}): PublishItem[] {
  const has: Record<PublishItem, boolean> = {
    phone: Boolean(w.phone),
    bio: w.bio.trim() !== "",
    skills: w.skills.length > 0,
    languages: w.languages.length > 0,
    consent: w.consent,
  };
  return PUBLISH_ITEMS.filter((item) => !has[item]);
}

/** The database's "phone,bio" detail as known items. */
export function publishItemsFromDetail(detail: unknown): PublishItem[] {
  const parts = typeof detail === "string" ? detail.split(",").map((p) => p.trim()) : [];
  return PUBLISH_ITEMS.filter((item) => parts.includes(item));
}

/** The most useful button on a row, beside View. */
export function nextStep(w: { verificationStatus: VerificationStatus }): "verify" | "restore" | "edit" {
  if (w.verificationStatus === "pending") return "verify";
  if (w.verificationStatus === "suspended") return "restore";
  return "edit";
}

/* ------------------------------------------------------------------------- */
/* Actions on one or many workers                                            */
/* ------------------------------------------------------------------------- */

export const WORKER_ACTIONS = ["publish", "unpublish", "suspend", "restore", "set_price"] as const;
export type WorkerAction = (typeof WORKER_ACTIONS)[number];
/** The database refuses more than this in one call. */
export const MAX_BULK = 100;

/** Which actions make sense for one worker right now. */
export function availableActions(w: { verificationStatus: VerificationStatus; isListed: boolean }): WorkerAction[] {
  return [w.isListed ? "unpublish" : "publish", "set_price", w.verificationStatus === "suspended" ? "restore" : "suspend"];
}

export type WorkerActionFailure = { id: string; code: string; missing: PublishItem[] };
export type WorkerActionRow = { id: string; ok: boolean; code: string | null; detail: string | null };

/** Split the result rows into how many worked and which did not. */
export function actionResult(rows: readonly WorkerActionRow[]): { done: number; failures: WorkerActionFailure[] } {
  const failures = rows
    .filter((r) => r.ok !== true)
    .map((r) => ({ id: r.id, code: r.code ?? "", missing: publishItemsFromDetail(r.detail) }));
  return { done: rows.length - failures.length, failures };
}

/* ------------------------------------------------------------------------- */
/* Worker form (spec 0012)                                                   */
/* ------------------------------------------------------------------------- */

export type PublishState = "draft" | "unpublished" | "published";

/**
 * Published is a published worker (live once verified). A worker who is not
 * published is a Draft until it was published once, and Unpublished after.
 */
export function publishState(w: { isListed: boolean; firstPublishedAt: string | null }): PublishState {
  if (w.isListed) return "published";
  return w.firstPublishedAt === null ? "draft" : "unpublished";
}

/**
 * The text fields of a form as one comparable string. Files (the photo
 * picker) are left out: photos waiting to upload are counted separately.
 */
export function formSnapshot(entries: Iterable<[string, unknown]>): string {
  const pairs: [string, string][] = [];
  for (const [name, value] of entries) {
    if (typeof value === "string") pairs.push([name, value]);
  }
  return JSON.stringify(pairs);
}

/** Changed since it opened: different values, or photos still waiting to upload. */
export function isFormChanged(start: string, now: string, waitingPhotos = 0): boolean {
  return start !== now || waitingPhotos > 0;
}
