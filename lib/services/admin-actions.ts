"use server";

import { randomUUID } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import {
  adminErrorKind,
  checkPhoto,
  photoPath,
  readWorkerForm,
  validateCategoryForm,
  validateWorkerForm,
  type AdminFormState,
} from "@/lib/admin";
import { readDisableForm } from "@/lib/admin-customers";
import { readRefundForm } from "@/lib/admin-payments";
import { ADMIN_TEXT, CACHE_TAGS, ROUTES } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { requireAdmin } from "@/lib/services/admin";

/*
 * Admin writes. Each action checks the admin on the server (requireAdmin) and
 * then calls the database, which checks is_admin() again and enforces the
 * rules (consent before listing, no deleting bought contacts, E.164 phones).
 *
 * After a write that changes public data, the public cache tags are expired,
 * so cached worker and category reads never outlive an admin edit.
 */

const PHOTO_BUCKET = "worker-photos";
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

/** Create (no id) or update a worker. On create, continues to the edit page. */
export async function saveWorker(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const rawId = formData.get("id");
  const id = typeof rawId === "string" && rawId ? rawId : null;
  if (id !== null && !isWorkerUuid(id)) return { status: "error", message: T.errors.notFound };

  const { supabase } = await requireAdmin(id ? ROUTES.adminWorker(id) : ROUTES.adminNewWorker);

  const { data: categories, error: catError } = await supabase.from("categories").select("slug");
  if (catError) return { status: "error", message: T.errors.generic };

  const values = readWorkerForm(formData);
  const { input, errors } = validateWorkerForm(
    values,
    (categories ?? []).map((c) => c.slug),
  );
  if (!input) {
    return { status: "error", message: T.errors.fixFields, fieldErrors: fieldErrorText(errors), values };
  }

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
    p_verification_status: input.verificationStatus,
    p_unlock_price_santim: input.unlockPriceSantim,
    p_consent: input.consent,
    p_is_listed: input.isListed,
    p_phone_e164: input.phoneE164,
  });
  if (error) {
    const state = dbError(error.code);
    const field = error.code === "DW002" ? "isListed" : error.code === "DW003" ? "phone" : null;
    return { ...state, values, fieldErrors: field ? { [field]: state.message ?? T.errors.generic } : undefined };
  }

  expirePublicWorkers();
  if (!id && typeof data === "string") redirect(`${ROUTES.adminWorker(data)}?created=1`);
  refresh();
  return { status: "success", message: T.workers.saved };
}

export async function uploadWorkerPhoto(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const workerId = String(formData.get("workerId") ?? "");
  if (!isWorkerUuid(workerId)) return { status: "error", message: T.errors.notFound };
  const { supabase } = await requireAdmin(ROUTES.adminWorker(workerId));

  const file = formData.get("photo");
  const check = checkPhoto(file instanceof File ? file : null);
  if (!check.ok) {
    return { status: "error", message: T.errors.fixFields, fieldErrors: { photo: T.fieldErrors[check.error] } };
  }

  const path = photoPath(workerId, check.ext, randomUUID());
  const upload = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, file as File, { contentType: (file as File).type, upsert: false });
  if (upload.error) return { status: "error", message: T.errors.generic };

  const { data: oldPath, error } = await supabase.rpc("admin_set_worker_photo", { p_id: workerId, p_path: path });
  if (error) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    return dbError(error.code);
  }
  if (typeof oldPath === "string" && oldPath !== path) {
    // Best effort: a leftover file is harmless and can be cleaned up later.
    await supabase.storage.from(PHOTO_BUCKET).remove([oldPath]);
  }

  expirePublicWorkers();
  refresh();
  return { status: "success", message: T.photo.uploaded };
}

export async function removeWorkerPhoto(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const workerId = String(formData.get("workerId") ?? "");
  if (!isWorkerUuid(workerId)) return { status: "error", message: T.errors.notFound };
  const { supabase } = await requireAdmin(ROUTES.adminWorker(workerId));

  const { data: oldPath, error } = await supabase.rpc("admin_set_worker_photo", { p_id: workerId, p_path: null });
  if (error) return dbError(error.code);
  if (typeof oldPath === "string") await supabase.storage.from(PHOTO_BUCKET).remove([oldPath]);

  expirePublicWorkers();
  refresh();
  return { status: "success", message: T.photo.removed };
}

export async function deleteWorker(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const workerId = String(formData.get("workerId") ?? "");
  if (!isWorkerUuid(workerId)) return { status: "error", message: T.errors.notFound };
  if (formData.get("confirm") !== "on") {
    return { status: "error", message: T.errors.fixFields, fieldErrors: { confirm: T.fieldErrors.required } };
  }
  const { supabase } = await requireAdmin(ROUTES.adminWorker(workerId));

  const { data: photo, error } = await supabase.rpc("admin_delete_worker", { p_id: workerId });
  if (error) return dbError(error.code);
  if (typeof photo === "string") await supabase.storage.from(PHOTO_BUCKET).remove([photo]);

  expirePublicWorkers();
  redirect(`${ROUTES.adminWorkers}?deleted=1`);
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
  const { supabase } = await requireAdmin(ROUTES.adminCategories);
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
  const { supabase } = await requireAdmin(ROUTES.adminCategories);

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
  const { supabase } = await requireAdmin(ROUTES.adminCategories);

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
  if (!isWorkerUuid(customerId)) return { status: "error", message: T.errors.notFound };

  const parsed = readDisableForm(formData);
  if (!parsed.ok) {
    const reason = typeof formData.get("reason") === "string" ? String(formData.get("reason")) : "";
    return parsed.error === "tooLong"
      ? { status: "error", message: T.errors.fixFields, fieldErrors: { reason: T.fieldErrors.tooLong }, values: { reason } }
      : { status: "error", message: T.errors.generic };
  }

  const { supabase } = await requireAdmin(ROUTES.adminCustomer(customerId));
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

  const { supabase } = await requireAdmin(ROUTES.adminPayment(paymentId));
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
