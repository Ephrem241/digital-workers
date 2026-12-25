"use server";

import { refresh, updateTag } from "next/cache";
import {
  adminErrorKind,
  parseEtbToSantim,
  readWorkerForm,
  validateCategoryForm,
  validateWorkerForm,
  WORKER_LIMITS,
  type AdminFormState,
} from "@/lib/admin";
import {
  actionResult,
  MAX_BULK,
  NOTE_MAX,
  publishItemsFromDetail,
  validateReview,
  WORKER_ACTIONS,
  type WorkerAction,
  type WorkerActionRow,
} from "@/lib/admin-workers";
import { isCustomerId, readDisableForm } from "@/lib/admin-customers";
import { readIssueNote, readRefundForm } from "@/lib/admin-payments";
import { ADMIN_TEXT, CACHE_TAGS, LOCATIONS, ROUTES } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { isWorkerPhotoKey } from "@/lib/media";
import { requireAdmin } from "@/lib/services/admin";

/*
 * Admin writes. Each action names the permission it needs (requireAdmin) and
 * then calls the database, which checks the same permission again, records the
 * change in the audit log and enforces the rules (what a published profile
 * needs, verification checks, no deleting bought contacts, E.164 phones).
 *
 * After a write that changes public data, the public cache tags are expired,
 * so cached worker and category reads never outlive an admin edit.
 */

const T = ADMIN_TEXT;

function dbError(code: string | undefined): AdminFormState {
  const kind = adminErrorKind(code);
  const message = kind === "generic" ? T.errors.generic : T.errors[kind];
  return { status: "error", message };
}

function fieldErrorText(errors: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, code] of Object.entries(errors)) {
    if (code) out[field] = T.fieldErrors[code as keyof typeof T.fieldErrors] ?? T.errors.generic;
  }
  return out;
}

function expirePublicWorkers() {
  updateTag(CACHE_TAGS.workers);
}

/* ------------------------------------------------------------------------- */
/* Workers                                                                   */
/* ------------------------------------------------------------------------- */

/** What saving a worker returns. `id` is set on success, so photos can follow. */
export type SaveWorkerState = AdminFormState & { id?: string };

/** Like dbError, and names what is missing when a profile cannot be published. */
function workerError(error: { code?: string; details?: string | null }): AdminFormState {
  if (error.code !== "DW010") return dbError(error.code);
  const items = publishItemsFromDetail(error.details).map((item) => T.publishItems[item]);
  return { status: "error", message: items.length > 0 ? T.notPublishable(items) : T.errors.notPublishable };
}

function fieldError(field: string, code: keyof typeof T.fieldErrors): AdminFormState {
  return { status: "error", message: T.errors.fixFields, fieldErrors: { [field]: T.fieldErrors[code] } };
}

/** The field a database error belongs to, so its message shows beside it. */
const SAVE_ERROR_FIELDS: Record<string, string> = {
  DW002: "consent",
  DW003: "phone",
  DW008: "phone",
  DW012: "note",
  DW013: "checks",
  DW014: "area",
};

/** Create (no id) or update a worker. The browser decides where to go next. */
export async function saveWorker(formData: FormData): Promise<SaveWorkerState> {
  const rawId = formData.get("id");
  const id = typeof rawId === "string" && rawId ? rawId : null;
  if (id !== null && !isWorkerUuid(id)) return { status: "error", message: T.errors.notFound };

  const { supabase } = await requireAdmin(id ? ROUTES.adminEditWorker(id) : ROUTES.adminNewWorker, "workers");

  const { data: categories, error: catError } = await supabase.from("categories").select("slug");
  if (catError) return { status: "error", message: T.errors.generic };

  const { input, errors } = validateWorkerForm(
    readWorkerForm(formData),
    (categories ?? []).map((c) => c.slug),
    id ? null : LOCATIONS.map((l) => l.label),
  );
  if (!input) return { status: "error", message: T.errors.fixFields, fieldErrors: fieldErrorText(errors) };

  const { data, error } = await supabase.rpc("admin_save_worker", {
    p_id: id,
    p_display_name: input.displayName,
    p_profession: input.profession,
    p_category_slug: input.categorySlug,
    p_location: input.location,
    p_location_slug: input.locationSlug,
    p_years_experience: input.yearsExperience,
    p_bio: input.bio,
    p_skills: input.skills,
    p_languages: input.languages,
    p_availability: input.availability,
    p_unlock_price_santim: input.unlockPriceSantim,
    p_consent: input.consent,
    p_is_listed: input.isListed,
    p_phone_e164: input.phoneE164,
    p_full_name: input.fullName,
    p_email: input.email,
    p_area: input.area,
    p_decision: input.review?.decision ?? null,
    p_checks: input.review?.checks ?? [],
    p_note: input.review?.note || null,
    p_specialization: input.specialization || null,
    p_neighborhood: input.neighborhood || null,
  });
  if (error) {
    const state = workerError(error);
    const field = SAVE_ERROR_FIELDS[error.code];
    return { ...state, fieldErrors: field ? { [field]: state.message ?? T.errors.generic } : undefined };
  }

  expirePublicWorkers();
  return { status: "success", id: id ?? String(data) };
}

/** Verify, reject or return to pending, with the checks and note kept in the history. */
export async function reviewWorker(
  workerId: string,
  decision: string,
  checks: string[],
  note: string,
): Promise<AdminFormState> {
  if (!isWorkerUuid(workerId)) return { status: "error", message: T.errors.notFound };
  const { supabase } = await requireAdmin(ROUTES.adminWorker(workerId), "workers");
  const { input, errors } = validateReview({ decision, checks, note });
  if (!input) return { status: "error", message: T.errors.fixFields, fieldErrors: fieldErrorText(errors) };

  const { error } = await supabase.rpc("admin_review_worker", {
    p_id: workerId,
    p_decision: input.decision,
    p_checks: input.checks,
    p_note: input.note || null,
  });
  if (error) return workerError(error);

  expirePublicWorkers();
  refresh();
  return { status: "success" };
}

/** `failures` holds one finished sentence per worker that could not be changed. */
export type WorkerActionState = AdminFormState & { done?: number; failures?: { id: string; reason: string }[] };

/**
 * Publish, unpublish, suspend, restore or set the price of 1 to 100 workers.
 * Each worker succeeds or fails alone, and the database checks every rule.
 */
export async function updateWorkers(
  ids: string[],
  action: WorkerAction,
  values: { note?: string; price?: string } = {},
): Promise<WorkerActionState> {
  const { supabase } = await requireAdmin(ROUTES.adminWorkers, "workers");
  // The arguments come from the browser, so their types prove nothing.
  if (!WORKER_ACTIONS.includes(action)) return { status: "error", message: T.errors.invalid };
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_BULK || !ids.every((id) => isWorkerUuid(id))) {
    return { status: "error", message: T.workerActions.tooMany };
  }

  const note = typeof values?.note === "string" ? values.note.trim() : "";
  if (note.length > NOTE_MAX) return fieldError("note", "tooLong");
  if (action === "suspend" && !note) return fieldError("note", "noteRequired");

  const price = action === "set_price" ? parseEtbToSantim(values?.price) : null;
  if (
    action === "set_price" &&
    (price === null || price < WORKER_LIMITS.priceMinSantim || price > WORKER_LIMITS.priceMaxSantim)
  ) {
    return fieldError("price", "priceRange");
  }

  const { data, error } = await supabase.rpc("admin_update_workers", {
    p_ids: ids,
    p_action: action,
    p_note: note || null,
    p_price_santim: price,
  });
  if (error) return workerError(error);

  const { done, failures } = actionResult((data ?? []) as WorkerActionRow[]);
  if (done > 0) {
    expirePublicWorkers();
    refresh();
  }
  return {
    status: failures.length === 0 ? "success" : "error",
    done,
    failures: failures.map((f) => ({
      id: f.id,
      reason: workerError({ code: f.code, details: f.missing.join(",") }).message ?? T.errors.generic,
    })),
  };
}

/**
 * Save the photo the browser just uploaded to the private bucket. The key
 * came from the media-upload-url Edge Function; the database checks that it
 * belongs to this worker (DW006), that consent is recorded (DW007) and the
 * limit of five (DW011). The public copy is made later by the outbox worker.
 */
export async function addWorkerPhoto(workerId: string, key: string): Promise<AdminFormState> {
  if (!isWorkerUuid(workerId)) return { status: "error", message: T.errors.notFound };
  if (!isWorkerPhotoKey(workerId, key)) return { status: "error", message: T.errors.photoNotForWorker };
  const { supabase } = await requireAdmin(ROUTES.adminEditWorker(workerId), "workers");
  const { error } = await supabase.rpc("admin_add_worker_photo", { p_worker_id: workerId, p_key: key });
  if (error) return dbError(error.code);
  refresh();
  return { status: "success", message: T.photo.uploaded };
}

/** Make one photo the main one, or remove it. Triggers queue the R2 work. */
export async function changeWorkerPhoto(
  workerId: string,
  photoId: string,
  change: "main" | "remove",
): Promise<AdminFormState> {
  if (!isWorkerUuid(workerId) || !isWorkerUuid(photoId)) return { status: "error", message: T.errors.notFound };
  if (change !== "main" && change !== "remove") return { status: "error", message: T.errors.invalid };
  const { supabase } = await requireAdmin(ROUTES.adminEditWorker(workerId), "workers");
  const { error } = await supabase.rpc(change === "main" ? "admin_set_main_photo" : "admin_remove_worker_photo", {
    p_worker_id: workerId,
    p_photo_id: photoId,
  });
  if (error) return dbError(error.code);

  expirePublicWorkers();
  refresh();
  return { status: "success", message: change === "main" ? T.photo.mainSaved : T.photo.removed };
}

/** Delete a worker. The database refuses when a customer bought the contact (DW001). */
export async function deleteWorker(workerId: string): Promise<AdminFormState> {
  if (!isWorkerUuid(workerId)) return { status: "error", message: T.errors.notFound };
  const { supabase } = await requireAdmin(ROUTES.adminWorker(workerId), "workers");

  // Triggers queue the delete of every photo, public and private.
  const { error } = await supabase.rpc("admin_delete_worker", { p_id: workerId });
  if (error) return dbError(error.code);

  expirePublicWorkers();
  return { status: "success" };
}

/* ------------------------------------------------------------------------- */
/* Categories (RLS: only admins may write)                                   */
/* ------------------------------------------------------------------------- */

function categoryValues(formData: FormData) {
  return {
    slug: String(formData.get("slug") ?? ""),
    name: String(formData.get("name") ?? ""),
    sortOrder: String(formData.get("sortOrder") ?? ""),
    isActive: formData.get("isActive") === "on",
  };
}

function expireCategories() {
  updateTag(CACHE_TAGS.categories);
  // Worker cards show the category name.
  updateTag(CACHE_TAGS.workers);
}

export async function createCategory(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { supabase } = await requireAdmin(ROUTES.adminCategories, "workers");
  const values = categoryValues(formData);
  const { value, errors } = validateCategoryForm({ ...values, slug: values.slug });
  if (!value) {
    const fieldErrors = fieldErrorText(errors);
    if (errors.slug === "invalidChoice") fieldErrors.slug = T.fieldErrors.slugFormat;
    return { status: "error", message: T.errors.fixFields, fieldErrors, values };
  }

  const { error } = await supabase.from("categories").insert({
    slug: value.slug,
    name: value.name,
    sort_order: value.sortOrder,
    is_active: value.isActive,
  });
  if (error) {
    const state = { ...dbError(error.code), values };
    return error.code === "23505" ? { ...state, fieldErrors: { slug: T.errors.duplicate } } : state;
  }

  expireCategories();
  refresh();
  return { status: "success", message: T.categories.created };
}

export async function updateCategory(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const id = String(formData.get("id") ?? "");
  if (!isWorkerUuid(id)) return { status: "error", message: T.errors.notFound };
  const { supabase } = await requireAdmin(ROUTES.adminCategories, "workers");

  // The slug is fixed after creation, so it is not read here.
  const { name, sortOrder, isActive } = categoryValues(formData);
  const values = { name, sortOrder, isActive };
  const { value, errors } = validateCategoryForm(values);
  if (!value) return { status: "error", message: T.errors.fixFields, fieldErrors: fieldErrorText(errors), values };

  const { data, error } = await supabase
    .from("categories")
    .update({ name: value.name, sort_order: value.sortOrder, is_active: value.isActive })
    .eq("id", id)
    .select("id");
  if (error) return { ...dbError(error.code), values };
  if (!data?.length) return { status: "error", message: T.errors.notFound };

  expireCategories();
  refresh();
  return { status: "success", message: T.categories.saved };
}

export async function deleteCategory(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const id = String(formData.get("id") ?? "");
  if (!isWorkerUuid(id)) return { status: "error", message: T.errors.notFound };
  const { supabase } = await requireAdmin(ROUTES.adminCategories, "workers");

  // Fails with 23503 while workers still use the category (on delete restrict).
  const { data, error } = await supabase.from("categories").delete().eq("id", id).select("id");
  if (error) return dbError(error.code);
  if (!data?.length) return { status: "error", message: T.errors.notFound };

  expireCategories();
  refresh();
  return { status: "success", message: T.categories.deleted };
}

/* ------------------------------------------------------------------------- */
/* Customers                                                                 */
/* ------------------------------------------------------------------------- */

/**
 * Disable or re-enable a customer account. The database refuses admin
 * accounts (DW004) and enforces the effect: a disabled account cannot start
 * a contact unlock. Nothing public changes, so no cache tag is expired.
 */
export async function setCustomerDisabled(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const customerId = String(formData.get("customerId") ?? "");
  if (!isCustomerId(customerId)) return { status: "error", message: T.errors.notFound };

  const parsed = readDisableForm(formData);
  if (!parsed.ok) {
    const reason = typeof formData.get("reason") === "string" ? String(formData.get("reason")) : "";
    return parsed.error === "tooLong"
      ? { status: "error", message: T.errors.fixFields, fieldErrors: { reason: T.fieldErrors.tooLong }, values: { reason } }
      : { status: "error", message: T.errors.generic };
  }

  const { supabase } = await requireAdmin(ROUTES.adminCustomer(customerId), "customers");
  const { error } = await supabase.rpc("admin_set_customer_disabled", {
    p_id: customerId,
    p_disabled: parsed.disable,
    p_reason: parsed.reason,
  });
  if (error) return dbError(error.code);

  refresh();
  return { status: "success", message: parsed.disable ? T.customers.access.disabled : T.customers.access.enabled };
}

/* ------------------------------------------------------------------------- */
/* Payments and refunds                                                      */
/* ------------------------------------------------------------------------- */

/**
 * Record a full refund of a paid payment, and remove the customer's access
 * only if the admin ticked it. The database checks the admin, refuses
 * payments that are not paid (DW005), takes the amount from the payment and
 * enforces revoked access everywhere. No money is sent: no payment provider
 * is integrated yet. Nothing public changes, so no cache tag is expired.
 */
export async function recordRefund(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const paymentId = String(formData.get("paymentId") ?? "");
  if (!isWorkerUuid(paymentId)) return { status: "error", message: T.errors.notFound };

  const parsed = readRefundForm(formData);
  if (!parsed.ok) {
    const fieldErrors: Record<string, string> = {};
    if (parsed.errors.reason) fieldErrors.reason = T.fieldErrors[parsed.errors.reason];
    if (parsed.errors.reference) fieldErrors.reference = T.fieldErrors.tooLong;
    if (parsed.errors.confirm) fieldErrors.confirmReturned = T.fieldErrors.confirmReturned;
    return { status: "error", message: T.errors.fixFields, fieldErrors, values: parsed.values };
  }

  const { supabase } = await requireAdmin(ROUTES.adminPayment(paymentId), "finance");
  const { error } = await supabase.rpc("admin_record_refund", {
    p_payment_id: paymentId,
    p_reason: parsed.value.reason,
    p_reference: parsed.value.reference,
    p_revoke_access: parsed.value.revokeAccess,
  });
  if (error) return { ...dbError(error.code), values: { ...parsed.value, reference: parsed.value.reference ?? "" } };

  refresh();
  const t = T.payments.refund;
  return { status: "success", message: parsed.value.revokeAccess ? t.recordedRevoked : t.recorded };
}

/**
 * Say how an open payment issue was dealt with, which clears "Needs review".
 * It moves no money and never unlocks a contact. The database refuses a
 * payment without an open issue (DW019).
 */
export async function settlePaymentIssue(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const paymentId = String(formData.get("paymentId") ?? "");
  if (!isWorkerUuid(paymentId)) return { status: "error", message: T.errors.notFound };

  const parsed = readIssueNote(formData);
  if (!parsed.ok) {
    return {
      status: "error",
      message: T.errors.fixFields,
      fieldErrors: { note: T.fieldErrors[parsed.error] },
      values: { note: parsed.note },
    };
  }

  const { supabase } = await requireAdmin(ROUTES.adminPayment(paymentId), "finance");
  const { error } = await supabase.rpc("admin_resolve_payment_issue", { p_id: paymentId, p_note: parsed.note });
  if (error) return { ...dbError(error.code), values: { note: parsed.note } };

  refresh();
  return { status: "success", message: T.payments.settle.done };
}

/**
 * Ask the provider about a pending payment. This only queues the check: the
 * outbox worker asks the provider, and its answer decides the status.
 */
export async function requestPaymentCheck(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const paymentId = String(formData.get("paymentId") ?? "");
  if (!isWorkerUuid(paymentId)) return { status: "error", message: T.errors.notFound };

  const { supabase } = await requireAdmin(ROUTES.adminPayment(paymentId), "finance");
  const { error } = await supabase.rpc("admin_request_payment_check", { p_id: paymentId });
  if (error) return dbError(error.code);

  refresh();
  return { status: "success", message: T.payments.checkNow.done };
}
