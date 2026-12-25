"use server";

import { refresh, updateTag } from "next/cache";
import { adminErrorKind, validateCategoryForm, type AdminFormState } from "@/lib/admin";
import {
  GENERAL_LIMITS,
  isAdminRole,
  isBrandSlot,
  isUserId,
  readGeneralForm,
  readPriceRules,
  readVersion,
  type AlertSettings,
  type ProviderMode,
} from "@/lib/admin-settings";
import { ADMIN_TEXT, CACHE_TAGS, ROUTES } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { isBrandKey, isCategoryIconKey } from "@/lib/media";
import { requireAdmin } from "@/lib/services/admin";
import { endAllSessions } from "@/lib/services/admin-sessions";

/*
 * Writes for /admin/settings (spec 0016). As in admin-actions.ts: each action
 * names the permission it needs, then the database checks it again, enforces
 * the rule and records the change. Public settings and categories expire
 * their cache tag, so the site shows an edit at once.
 */

const T = ADMIN_TEXT;
const S = ADMIN_TEXT.settings;
const tab = ROUTES.adminSettingsTab;

type DbError = { code?: string; details?: string | null };

const failed = (message: string, fieldErrors?: Record<string, string>): AdminFormState => ({
  status: "error",
  message,
  fieldErrors,
});
const done = (message: string): AdminFormState => ({ status: "success", message });
const bad = () => failed(T.errors.invalid);

function dbError(error: DbError): AdminFormState {
  const kind = adminErrorKind(error.code);
  return failed(kind === "generic" ? T.errors.generic : T.errors[kind]);
}

function fieldTexts(errors: Record<string, string | undefined>, own: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [field, code] of Object.entries(errors)) {
    if (code) out[field] = own[code] ?? T.fieldErrors[code as keyof typeof T.fieldErrors] ?? T.errors.generic;
  }
  return out;
}

/** Text from a dialog, cut so nothing huge reaches the database. */
const short = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/* General -------------------------------------------------------------------- */

export async function saveGeneralSettings(formData: FormData): Promise<AdminFormState> {
  const { supabase } = await requireAdmin(tab("general"), "settings");
  const { value, errors } = readGeneralForm(formData);
  if (!value) return failed(T.errors.fixFields, fieldTexts(errors));
  const version = readVersion(formData.get("version"));
  if (version === null) return failed(T.errors.staleVersion);
  const { error } = await supabase.rpc("admin_save_general", {
    p_name: value.name,
    p_description: value.description,
    p_support_email: value.supportEmail,
    p_support_phone: value.supportPhone,
    p_version: version,
  });
  if (error) return dbError(error);
  updateTag(CACHE_TAGS.settings);
  refresh();
  return done(S.save.saved);
}

export async function setMaintenance(on: boolean, message: string): Promise<AdminFormState> {
  if (typeof on !== "boolean" || typeof message !== "string") return bad();
  const { supabase } = await requireAdmin(tab("general"), "settings");
  if (message.trim().length > GENERAL_LIMITS.messageMax) {
    return failed(T.errors.fixFields, { message: T.fieldErrors.tooLong });
  }
  const { error } = await supabase.rpc("admin_set_maintenance", { p_on: on, p_message: message });
  if (error) return dbError(error);
  updateTag(CACHE_TAGS.settings);
  refresh();
  return done(on ? S.maintenance.turnedOn : S.maintenance.turnedOff);
}

/** Use an uploaded image, or the built-in one when `key` is null. The database deletes the old file. */
export async function setBrandImage(slot: string, key: string | null): Promise<AdminFormState> {
  if (!isBrandSlot(slot) || (key !== null && !isBrandKey(key))) return bad();
  const { supabase } = await requireAdmin(tab("general"), "settings");
  const { error } = await supabase.rpc("admin_set_brand_image", { p_slot: slot, p_key: key });
  if (error) return dbError(error);
  updateTag(CACHE_TAGS.settings);
  refresh();
  return done(key ? S.logo.saved : S.logo.removed);
}

/** Drop every cached public read, for example after a change made with SQL. */
export async function refreshPublicPages(): Promise<AdminFormState> {
  await requireAdmin(tab("general"), "settings");
  for (const tag of Object.values(CACHE_TAGS)) updateTag(tag);
  refresh();
  return done(S.quick.refreshed);
}

/* Prices ----------------------------------------------------------------------- */

export async function savePriceRules(formData: FormData): Promise<AdminFormState> {
  const { supabase } = await requireAdmin(tab("pricing"), "settings");
  const { value, errors } = readPriceRules(formData);
  if (!value) {
    const own = { minAboveMax: S.pricing.minAboveMax, defaultOutside: S.pricing.defaultOutside };
    return failed(T.errors.fixFields, fieldTexts(errors, own));
  }
  const version = readVersion(formData.get("version"));
  if (version === null) return failed(T.errors.staleVersion);
  const { error } = await supabase.rpc("admin_save_price_rules", {
    p_default: value.defaultSantim,
    p_min: value.minSantim,
    p_max: value.maxSantim,
    p_version: version,
  });
  if (error) return dbError(error);
  refresh();
  return done(S.pricing.saved);
}

/* Admins and security ------------------------------------------------------------- */

export async function grantAdminRole(email: string, role: string): Promise<AdminFormState> {
  const { supabase } = await requireAdmin(tab("admins"), "roles");
  const errors: Record<string, string> = {};
  const address = short(email, 320);
  if (!address) errors.email = T.fieldErrors.required;
  if (!isAdminRole(role)) errors.role = T.fieldErrors.invalidChoice;
  if (Object.keys(errors).length > 0) return failed(T.errors.fixFields, errors);
  const { error } = await supabase.rpc("admin_grant_role", { p_email: address, p_role: role });
  if (error) {
    const state = error.code === "P0002" ? failed(S.admins.notFound) : dbError(error);
    return { ...state, fieldErrors: { email: state.message ?? "" } };
  }
  refresh();
  return done(S.admins.added);
}

export async function updateAdmin(id: string, name: string, role: string): Promise<AdminFormState> {
  if (!isUserId(id) || !isAdminRole(role)) return bad();
  const { supabase } = await requireAdmin(tab("admins"), "roles");
  const clean = typeof name === "string" ? name.trim() : "";
  if (!clean) return failed(T.errors.fixFields, { name: T.fieldErrors.required });
  if (clean.length > 80) return failed(T.errors.fixFields, { name: T.fieldErrors.tooLong });
  const { error } = await supabase.rpc("admin_update_admin", { p_id: id, p_name: clean, p_role: role });
  if (error) return dbError(error);
  refresh();
  return done(S.admins.saved);
}

/**
 * Turning off or removing an admin ends their access in the database first,
 * which is what protects the data. Ending their Clerk sessions comes after;
 * if Clerk fails, the message says so and the access is already gone.
 */
export async function setAdminActive(id: string, active: boolean): Promise<AdminFormState> {
  if (!isUserId(id) || typeof active !== "boolean") return bad();
  const { supabase } = await requireAdmin(tab("admins"), "roles");
  const { error } = await supabase.rpc("admin_set_admin_active", { p_id: id, p_active: active });
  if (error) return dbError(error);
  const signedOut = active || (await endAllSessions(id));
  refresh();
  if (active) return done(S.admins.turnedOnDone);
  return done(signedOut ? S.admins.turnedOffDone : S.admins.signOutFailed);
}

export async function removeAdmin(id: string): Promise<AdminFormState> {
  if (!isUserId(id)) return bad();
  const { supabase } = await requireAdmin(tab("admins"), "roles");
  const { error } = await supabase.rpc("admin_remove_admin", { p_id: id });
  if (error) return dbError(error);
  const signedOut = await endAllSessions(id);
  refresh();
  return done(signedOut ? S.admins.removedDone : S.admins.signOutFailed);
}

/** Recorded before Clerk is asked: the database also checks that `id` is an admin. */
export async function signOutAdmin(id: string): Promise<AdminFormState> {
  if (!isUserId(id)) return bad();
  const { supabase } = await requireAdmin(tab("security"), "roles");
  const { error } = await supabase.rpc("admin_record_sign_out", { p_id: id });
  if (error) return dbError(error);
  if (!(await endAllSessions(id))) return failed(S.admins.signOutOnlyFailed);
  refresh();
  return done(S.admins.signedOutDone);
}

export async function setRequireTwoFactor(on: boolean): Promise<AdminFormState> {
  if (typeof on !== "boolean") return bad();
  const { supabase } = await requireAdmin(tab("security"), "roles");
  const { error } = await supabase.rpc("admin_set_require_2fa", { p_on: on });
  if (error) return dbError(error);
  refresh();
  return done(on ? S.security.turnedOn : S.security.turnedOff);
}

/* Categories ------------------------------------------------------------------------- */

function expireCategories() {
  updateTag(CACHE_TAGS.categories);
  // Worker cards show the category name.
  updateTag(CACHE_TAGS.workers);
}

/** Add a category at the end of the list. */
export async function createCategory(input: { name: string; slug: string; isActive: boolean }): Promise<AdminFormState> {
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  const { value, errors } = validateCategoryForm({
    name: input?.name,
    slug: input?.slug ?? "",
    sortOrder: "",
    isActive: input?.isActive,
  });
  if (!value) {
    const fieldErrors = fieldTexts(errors);
    if (errors.slug === "invalidChoice") fieldErrors.slug = T.fieldErrors.slugFormat;
    return failed(T.errors.fixFields, fieldErrors);
  }
  const { data: last } = await supabase
    .from("categories")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);
  const { error } = await supabase.from("categories").insert({
    slug: value.slug,
    name: value.name,
    sort_order: (last?.[0]?.sort_order ?? 0) + 10,
    is_active: value.isActive,
  });
  if (error) {
    const state = dbError(error);
    return error.code === "23505" ? { ...state, fieldErrors: { slug: T.errors.duplicate } } : state;
  }
  expireCategories();
  refresh();
  return done(S.categories.created);
}

/** The slug is fixed after creation, because links use it. */
export async function updateCategory(id: string, input: { name: string; isActive: boolean }): Promise<AdminFormState> {
  if (!isWorkerUuid(id)) return bad();
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  const { value, errors } = validateCategoryForm({ name: input?.name, sortOrder: "", isActive: input?.isActive });
  if (!value) return failed(T.errors.fixFields, fieldTexts(errors));
  const { data, error } = await supabase
    .from("categories")
    .update({ name: value.name, is_active: value.isActive })
    .eq("id", id)
    .select("id");
  if (error) return dbError(error);
  if (!data?.length) return failed(T.errors.notFound);
  expireCategories();
  refresh();
  return done(S.categories.saved);
}

export async function deleteCategory(id: string): Promise<AdminFormState> {
  if (!isWorkerUuid(id)) return bad();
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  // Fails with 23503 while workers still use the category (on delete restrict).
  const { data, error } = await supabase.from("categories").delete().eq("id", id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return failed(T.errors.notFound);
  expireCategories();
  refresh();
  return done(S.categories.deleted);
}

/** Use an uploaded icon, or the built-in one when `key` is null. */
export async function setCategoryIcon(id: string, key: string | null): Promise<AdminFormState> {
  if (!isWorkerUuid(id) || (key !== null && !isCategoryIconKey(id, key))) return bad();
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  const { data, error } = await supabase.from("categories").update({ icon_key: key }).eq("id", id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return failed(T.errors.notFound);
  expireCategories();
  refresh();
  return done(key ? S.categories.iconSaved : S.categories.iconRemoved);
}

const isIdList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.length <= 500 && v.every((x) => typeof x === "string" && isWorkerUuid(x));

/** Save the whole order. The database refuses a list that no longer matches (DW021). */
export async function reorderCategories(ids: string[]): Promise<AdminFormState> {
  if (!isIdList(ids)) return bad();
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  const { error } = await supabase.rpc("admin_reorder_categories", { p_ids: ids });
  if (error) return dbError(error);
  expireCategories();
  refresh();
  return done(S.categories.ordered);
}

export async function reorderSubcategories(categoryId: string, ids: string[]): Promise<AdminFormState> {
  if (!isWorkerUuid(categoryId) || !isIdList(ids)) return bad();
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  const { error } = await supabase.rpc("admin_reorder_subcategories", { p_category_id: categoryId, p_ids: ids });
  if (error) return dbError(error);
  refresh();
  return done(S.categories.ordered);
}

/** Add (no id) or change a subcategory. The public site does not show them, so no tag is expired. */
export async function saveSubcategory(
  categoryId: string,
  id: string | null,
  input: { name: string; isActive: boolean },
): Promise<AdminFormState> {
  if (!isWorkerUuid(categoryId) || (id !== null && !isWorkerUuid(id))) return bad();
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  const { value, errors } = validateCategoryForm({ name: input?.name, sortOrder: "", isActive: input?.isActive });
  if (!value) return failed(T.errors.fixFields, fieldTexts(errors));

  let error: DbError | null;
  let found = true;
  if (id === null) {
    const { data: last } = await supabase
      .from("subcategories")
      .select("sort_order")
      .eq("category_id", categoryId)
      .order("sort_order", { ascending: false })
      .limit(1);
    ({ error } = await supabase.from("subcategories").insert({
      category_id: categoryId,
      name: value.name,
      sort_order: (last?.[0]?.sort_order ?? 0) + 10,
      is_active: value.isActive,
    }));
  } else {
    const result = await supabase
      .from("subcategories")
      .update({ name: value.name, is_active: value.isActive })
      .eq("id", id)
      .select("id");
    error = result.error;
    found = Boolean(result.data?.length);
  }
  if (error?.code === "23505") return failed(S.categories.subDuplicate, { name: S.categories.subDuplicate });
  if (error) return dbError(error);
  if (!found) return failed(T.errors.notFound);
  refresh();
  return done(id === null ? S.categories.subCreated : S.categories.subSaved);
}

export async function deleteSubcategory(id: string): Promise<AdminFormState> {
  if (!isWorkerUuid(id)) return bad();
  const { supabase } = await requireAdmin(tab("categories"), "workers");
  const { data, error } = await supabase.from("subcategories").delete().eq("id", id).select("id");
  if (error?.code === "23503") return failed(S.categories.subInUse);
  if (error) return dbError(error);
  if (!data?.length) return failed(T.errors.notFound);
  refresh();
  return done(S.categories.subDeleted);
}

/* Payments, alerts, jobs ---------------------------------------------------------------- */

export async function setPaymentProvider(code: string, enabled: boolean, mode: ProviderMode): Promise<AdminFormState> {
  if (typeof code !== "string" || typeof enabled !== "boolean" || (mode !== "test" && mode !== "live")) return bad();
  const { supabase } = await requireAdmin(tab("payments"), "settings");
  const { error } = await supabase.rpc("admin_set_payment_provider", { p_code: code, p_enabled: enabled, p_mode: mode });
  if (error) {
    const reason = error.code === "DW026" ? S.payments.refused[error.details ?? ""] : undefined;
    return reason ? failed(reason) : dbError(error);
  }
  refresh();
  return done(S.payments.saved);
}

export async function saveAlertSettings(next: AlertSettings): Promise<AdminFormState> {
  const { supabase } = await requireAdmin(tab("notifications"), null);
  const { error } = await supabase.rpc("admin_save_alert_settings", {
    p_purchases: next?.purchases === true,
    p_payments: next?.payments === true,
    p_verification: next?.verification === true,
    p_system: next?.system === true,
  });
  if (error) return dbError(error);
  refresh();
  return done(S.notifications.saved);
}

/** `upTo` is the newest alert the admin was shown, so one that arrives later stays new. */
export async function markAlertsSeen(upTo: string): Promise<void> {
  if (typeof upTo !== "string" || Number.isNaN(Date.parse(upTo))) return;
  const { supabase } = await requireAdmin(ROUTES.admin, null);
  await supabase.rpc("admin_mark_alerts_seen", { p_upto: upTo });
}

export async function retryJob(id: number): Promise<AdminFormState> {
  if (!Number.isSafeInteger(id) || id <= 0) return bad();
  const { supabase } = await requireAdmin(tab("system"), "settings");
  const { error } = await supabase.rpc("admin_retry_job", { p_id: id });
  if (error) return dbError(error);
  refresh();
  return done(S.system.retried);
}
