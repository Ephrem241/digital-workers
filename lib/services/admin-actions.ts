"use server";

import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import type { AdminWorker, AdminPayment, AdminStats, Category } from "@/types";

export type AdminActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export async function requireAdmin() {
  const supabase = await createClient();
  if (!supabase) redirect(ROUTES.loginThen(ROUTES.admin));

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect(ROUTES.loginThen(ROUTES.admin));

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profile?.role !== "admin") {
    redirect(ROUTES.home);
  }

  return { supabase, user: data.user };
}

/* ------------------------------------------------------------------------- */
/* Stats                                                                     */
/* ------------------------------------------------------------------------- */

export async function getAdminStats(): Promise<AdminStats | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc("admin_stats");
  if (error) return null;
  return data as AdminStats;
}

/* ------------------------------------------------------------------------- */
/* Workers                                                                   */
/* ------------------------------------------------------------------------- */

export async function getAdminWorkers(params: {
  page?: number;
  search?: string;
  categorySlug?: string;
  status?: string;
}): Promise<{ workers: AdminWorker[]; total: number; page: number; totalPages: number }> {
  const { supabase } = await requireAdmin();
  const page = params.page && params.page > 0 ? params.page : 1;
  const pageSize = 20;

  let query = supabase
    .from("workers")
    .select("*", { count: "exact" });

  if (params.search) {
    query = query.or(
      `display_name.ilike.%${params.search}%,profession.ilike.%${params.search}%`
    );
  }
  if (params.categorySlug) {
    const { data: cat } = await supabase
      .from("categories")
      .select("id")
      .eq("slug", params.categorySlug)
      .maybeSingle();
    if (cat) query = query.eq("category_id", cat.id);
  }
  if (params.status) {
    if (params.status === "listed") query = query.eq("is_listed", true);
    else if (params.status === "unlisted") query = query.eq("is_listed", false);
    else query = query.eq("verification_status", params.status);
  }

  const from = (page - 1) * pageSize;
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(from, from + pageSize - 1);

  if (error) return { workers: [], total: 0, page: 1, totalPages: 1 };

  const workers: AdminWorker[] = (data ?? []).map((w) => ({
    id: w.id,
    displayName: w.display_name,
    profession: w.profession,
    categoryId: w.category_id,
    location: w.location,
    locationSlug: w.location_slug,
    yearsExperience: w.years_experience,
    bio: w.bio,
    skills: w.skills ?? [],
    languages: w.languages ?? [],
    availability: w.availability,
    verificationStatus: w.verification_status,
    unlockPriceSantim: w.unlock_price_santim,
    photoPath: w.photo_path,
    isListed: w.is_listed,
    consentRecordedAt: w.consent_recorded_at,
    createdAt: w.created_at,
    updatedAt: w.updated_at,
  }));

  const total = count ?? 0;
  return { workers, total, page, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getAdminWorker(id: string): Promise<AdminWorker | null> {
  await requireAdmin();
  const supabase = await createClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("workers")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!data) return null;

  return {
    id: data.id,
    displayName: data.display_name,
    profession: data.profession,
    categoryId: data.category_id,
    location: data.location,
    locationSlug: data.location_slug,
    yearsExperience: data.years_experience,
    bio: data.bio,
    skills: data.skills ?? [],
    languages: data.languages ?? [],
    availability: data.availability,
    verificationStatus: data.verification_status,
    unlockPriceSantim: data.unlock_price_santim,
    photoPath: data.photo_path,
    isListed: data.is_listed,
    consentRecordedAt: data.consent_recorded_at,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function createWorkerAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin();

  const displayName = String(formData.get("displayName") ?? "").trim();
  const profession = String(formData.get("profession") ?? "").trim();
  const categorySlug = String(formData.get("categorySlug") ?? "").trim();
  const location = String(formData.get("location") ?? "").trim();
  const locationSlug = String(formData.get("locationSlug") ?? "").trim();
  const yearsExperience = parseInt(String(formData.get("yearsExperience") ?? "0"), 10);
  const bio = String(formData.get("bio") ?? "").trim();
  const skillsRaw = String(formData.get("skills") ?? "");
  const languagesRaw = String(formData.get("languages") ?? "");
  const availability = String(formData.get("availability") ?? "flexible").trim();
  const verificationStatus = String(formData.get("verificationStatus") ?? "pending").trim();
  const unlockPrice = parseInt(String(formData.get("unlockPriceSantim") ?? "5000"), 10);
  const consent = formData.get("consent") === "on";
  const phoneE164 = String(formData.get("phoneE164") ?? "").trim();

  const skills = skillsRaw ? skillsRaw.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const languages = languagesRaw
    ? languagesRaw.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const fieldErrors: Record<string, string> = {};
  if (!displayName) fieldErrors.displayName = ADMIN_TEXT.errors.required;
  if (displayName.length > 80) fieldErrors.displayName = ADMIN_TEXT.errors.nameTooLong;
  if (!profession) fieldErrors.profession = ADMIN_TEXT.errors.required;
  if (!categorySlug) fieldErrors.categorySlug = ADMIN_TEXT.errors.required;
  if (!location) fieldErrors.location = ADMIN_TEXT.errors.required;
  if (!locationSlug) fieldErrors.locationSlug = ADMIN_TEXT.errors.required;
  if (Number.isNaN(yearsExperience)) fieldErrors.yearsExperience = ADMIN_TEXT.errors.invalidNumber;
  if (unlockPrice < 100 || unlockPrice > 100000000) fieldErrors.unlockPriceSantim = ADMIN_TEXT.errors.invalidPrice;

  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", message: ADMIN_TEXT.errors.fixFields, fieldErrors, values: { displayName, profession, location, locationSlug } };
  }

  const supabase = await createClient();
  if (!supabase) return { status: "error", message: ADMIN_TEXT.errors.unavailable };

  const { error } = await supabase.rpc("admin_create_worker", {
    p_display_name: displayName,
    p_profession: profession,
    p_category_slug: categorySlug,
    p_location: location,
    p_location_slug: locationSlug,
    p_years_experience: yearsExperience,
    p_bio: bio,
    p_skills: skills,
    p_languages: languages,
    p_availability: availability,
    p_verification_status: verificationStatus,
    p_unlock_price_santim: unlockPrice,
    p_consent: consent,
    p_phone_e164: phoneE164 || null,
  });

  if (error) {
    return { status: "error", message: error.message || ADMIN_TEXT.errors.generic };
  }

  redirect(ROUTES.adminWorkers);
}

export async function updateWorkerAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { status: "error", message: ADMIN_TEXT.errors.generic };

  await requireAdmin();

  const displayName = String(formData.get("displayName") ?? "").trim() || null;
  const profession = String(formData.get("profession") ?? "").trim() || null;
  const categorySlug = String(formData.get("categorySlug") ?? "").trim() || null;
  const location = String(formData.get("location") ?? "").trim() || null;
  const locationSlug = String(formData.get("locationSlug") ?? "").trim() || null;
  const yearsExperienceRaw = String(formData.get("yearsExperience") ?? "");
  const yearsExperience = yearsExperienceRaw ? parseInt(yearsExperienceRaw, 10) : null;
  const bio = String(formData.get("bio") ?? "").trim() || null;
  const skillsRaw = String(formData.get("skills") ?? "");
  const languagesRaw = String(formData.get("languages") ?? "");
  const availability = String(formData.get("availability") ?? "").trim() || null;
  const verificationStatus = String(formData.get("verificationStatus") ?? "").trim() || null;
  const unlockPriceRaw = String(formData.get("unlockPriceSantim") ?? "");
  const unlockPriceSantim = unlockPriceRaw ? parseInt(unlockPriceRaw, 10) : null;
  const consent = formData.get("consent") === "on";
  const phoneE164 = String(formData.get("phoneE164") ?? "").trim();

  const skills = skillsRaw ? skillsRaw.split(",").map((s) => s.trim()).filter(Boolean) : null;
  const languages = languagesRaw
    ? languagesRaw.split(",").map((s) => s.trim()).filter(Boolean)
    : null;

  const fieldErrors: Record<string, string> = {};
  if (displayName && displayName.length > 80) fieldErrors.displayName = ADMIN_TEXT.errors.nameTooLong;
  if (unlockPriceSantim !== null && (unlockPriceSantim < 100 || unlockPriceSantim > 100000000)) {
    fieldErrors.unlockPriceSantim = ADMIN_TEXT.errors.invalidPrice;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", message: ADMIN_TEXT.errors.fixFields, fieldErrors, values: { id, displayName, profession, location } };
  }

  const supabase = await createClient();
  if (!supabase) return { status: "error", message: ADMIN_TEXT.errors.unavailable };

  const { error } = await supabase.rpc("admin_update_worker", {
    p_id: id,
    p_display_name: displayName,
    p_profession: profession,
    p_category_slug: categorySlug,
    p_location: location,
    p_location_slug: locationSlug,
    p_years_experience: yearsExperience,
    p_bio: bio,
    p_skills: skills,
    p_languages: languages,
    p_availability: availability,
    p_verification_status: verificationStatus,
    p_unlock_price_santim: unlockPriceSantim,
    p_consent: consent,
    p_phone_e164: phoneE164 || null,
  });

  if (error) {
    return { status: "error", message: error.message || ADMIN_TEXT.errors.generic };
  }

  redirect(ROUTES.adminWorker(id));
}

export async function deleteWorkerAction(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: ADMIN_TEXT.errors.unavailable };

  const { error } = await supabase.rpc("admin_delete_worker", { p_id: id });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/* ------------------------------------------------------------------------- */
/* Categories                                                                */
/* ------------------------------------------------------------------------- */

export async function getAdminCategories(): Promise<Category[]> {
  await requireAdmin();
  const supabase = await createClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("categories")
    .select("id, slug, name, sort_order, is_active, created_at, updated_at")
    .order("sort_order");

  return (data ?? []).map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    sortOrder: c.sort_order,
    isActive: c.is_active,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
  }));
}

export async function createCategoryAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin();

  const slug = String(formData.get("slug") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();

  const fieldErrors: Record<string, string> = {};
  if (!slug) fieldErrors.slug = ADMIN_TEXT.errors.required;
  else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fieldErrors.slug = ADMIN_TEXT.errors.invalidSlug;
  if (!name) fieldErrors.name = ADMIN_TEXT.errors.required;

  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", message: ADMIN_TEXT.errors.fixFields, fieldErrors };
  }

  const supabase = await createClient();
  if (!supabase) return { status: "error", message: ADMIN_TEXT.errors.unavailable };

  const { error } = await supabase.rpc("admin_create_category", { p_slug: slug, p_name: name });
  if (error) {
    if (error.code === "23505") {
      return { status: "error", message: ADMIN_TEXT.errors.duplicateSlug, fieldErrors: { slug: ADMIN_TEXT.errors.duplicateSlug } };
    }
    return { status: "error", message: error.message || ADMIN_TEXT.errors.generic };
  }

  return { status: "success", message: ADMIN_TEXT.categoryCreated };
}

export async function updateCategoryAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { status: "error", message: ADMIN_TEXT.errors.generic };

  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim() || null;
  const isActiveRaw = String(formData.get("isActive") ?? "");
  const isActive = isActiveRaw === "on" ? true : isActiveRaw === "off" ? false : null;

  const supabase = await createClient();
  if (!supabase) return { status: "error", message: ADMIN_TEXT.errors.unavailable };

  const { error } = await supabase.rpc("admin_update_category", {
    p_id: id,
    p_name: name,
    p_is_active: isActive,
  });

  if (error) return { status: "error", message: error.message || ADMIN_TEXT.errors.generic };
  return { status: "success", message: ADMIN_TEXT.categoryUpdated };
}

export async function deleteCategoryAction(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: ADMIN_TEXT.errors.unavailable };

  const { error } = await supabase.rpc("admin_delete_category", { p_id: id });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/* ------------------------------------------------------------------------- */
/* Upload worker photo (Supabase Storage)                                    */
/* ------------------------------------------------------------------------- */

export async function uploadWorkerPhoto(
  workerId: string,
  file: File,
): Promise<{ ok: boolean; path?: string; error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: ADMIN_TEXT.errors.unavailable };

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
  if (!["jpg", "jpeg", "png", "webp"].includes(ext)) {
    return { ok: false, error: ADMIN_TEXT.errors.invalidPhotoType };
  }

  const path = `workers/${workerId}.${ext}`;

  const { error } = await supabase.storage
    .from("worker-photos")
    .upload(path, file, { contentType: file.type, upsert: true });

  if (error) return { ok: false, error: error.message };

  const { error: updateError } = await supabase
    .from("workers")
    .update({ photo_path: path })
    .eq("id", workerId);

  if (updateError) {
    await supabase.storage.from("worker-photos").remove([path]);
    return { ok: false, error: updateError.message };
  }

  return { ok: true, path };
}

/* ------------------------------------------------------------------------- */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------- */

export async function getWorkerPhotoUrl(photoPath: string | null): Promise<string | null> {
  if (!photoPath) return null;
  const supabase = await createClient();
  if (!supabase) return null;

  const { data } = supabase.storage.from("worker-photos").getPublicUrl(photoPath);
  return data.publicUrl;
}

export function formatPriceSantim(santim: number): string {
  return new Intl.NumberFormat("en-US").format(santim);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
}
