/**
 * Pure helpers for the admin dashboard: form validation, money parsing, slugs
 * and mapping rows from the admin RPCs. No Supabase or Next.js imports, so
 * this file can be unit-tested directly.
 *
 * The database enforces the same rules again
 * (supabase/migrations/0004_admin_dashboard.sql); validation here only gives
 * admins clear, per-field messages.
 */

import { isE164 } from "./contact-unlock.ts";
import type { Availability, VerificationStatus } from "../types/index.ts";

/** Items per page on the admin worker list. The database caps this at 100. */
export const ADMIN_PAGE_SIZE = 20;

/** Limits, matching the check constraints on public.workers and public.categories. */
export const WORKER_LIMITS = {
  nameMax: 80,
  professionMax: 80,
  locationMax: 80,
  slugMax: 60,
  bioMax: 2000,
  yearsMax: 60,
  skillsMax: 20,
  languagesMax: 10,
  listItemMax: 40,
  /** 1 ETB to 1,000,000 ETB, in santim. */
  priceMinSantim: 100,
  priceMaxSantim: 100_000_000,
} as const;

export const CATEGORY_LIMITS = { nameMax: 60, slugMax: 60, sortOrderMax: 100_000 } as const;

/** Worker photos: matches the storage bucket's limits. */
export const PHOTO_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  types: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>,
} as const;

export const AVAILABILITIES: readonly Availability[] = ["full-time", "part-time", "live-in", "flexible"];
export const VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  "pending",
  "verified",
  "rejected",
  "suspended",
];

/** Filters on the worker list: listing state or a verification status. */
export type AdminStatusFilter = "listed" | "hidden" | VerificationStatus;
export const STATUS_FILTERS: readonly AdminStatusFilter[] = ["listed", "hidden", ...VERIFICATION_STATUSES];

/* ------------------------------------------------------------------------- */
/* Types                                                                     */
/* ------------------------------------------------------------------------- */

export type AdminWorkerListItem = {
  id: string;
  displayName: string;
  profession: string;
  categoryName: string;
  location: string;
  yearsExperience: number;
  verificationStatus: VerificationStatus;
  unlockPriceSantim: number;
  photoPath: string | null;
  isListed: boolean;
  hasPhone: boolean;
  createdAt: string;
};

export type AdminWorkerDetail = {
  id: string;
  displayName: string;
  profession: string;
  categorySlug: string;
  location: string;
  yearsExperience: number;
  bio: string;
  skills: string[];
  languages: string[];
  availability: Availability;
  verificationStatus: VerificationStatus;
  unlockPriceSantim: number;
  photoPath: string | null;
  isListed: boolean;
  consentRecordedAt: string | null;
  phoneE164: string | null;
  /** Customers who bought this contact. A worker with purchases cannot be deleted. */
  purchaseCount: number;
  createdAt: string;
  updatedAt: string;
};

export type AdminCategory = {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
};

export type AdminStats = {
  totalWorkers: number;
  listedWorkers: number;
  verifiedWorkers: number;
  pendingWorkers: number;
  activeCategories: number;
  totalCustomers: number;
  recentWorkers: {
    id: string;
    displayName: string;
    profession: string;
    isListed: boolean;
    verificationStatus: VerificationStatus;
    createdAt: string;
  }[];
  recentPayments: {
    id: string;
    amountSantim: number;
    status: string;
    createdAt: string;
    /** null when the worker was deleted. */
    workerName: string | null;
  }[];
};

/** What an admin form action returns. Messages are already user-facing text. */
export type AdminFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  /**
   * The submitted values, returned with an error so the form can show them
   * again (React resets a form after its action runs). Never secrets.
   */
  values?: Record<string, string | boolean>;
};

/* ------------------------------------------------------------------------- */
/* Small parsers                                                             */
/* ------------------------------------------------------------------------- */

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Collapse whitespace and trim. */
export function cleanText(value: unknown): string {
  return str(value).trim().replace(/\s+/g, " ");
}

/** "Addis Ababa" -> "addis-ababa". Empty when nothing usable is left. */
export function slugify(value: unknown, maxLength: number = WORKER_LIMITS.slugMax): string {
  return str(value)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
}

export function isSlug(value: string, maxLength: number = WORKER_LIMITS.slugMax): boolean {
  return value.length <= maxLength && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}

/**
 * Parse a birr amount typed by an admin ("50", "1,250", "49.50") into integer
 * santim. At most two decimals. null when it is not a valid amount.
 */
export function parseEtbToSantim(value: unknown): number | null {
  const raw = str(value).trim().replace(/,/g, "");
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return null;
  const santim = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(santim) ? santim : null;
}

/** Integer santim back to a form value: 5000 -> "50", 4950 -> "49.50". */
export function santimToEtbInput(santim: number): string {
  const birr = Math.floor(santim / 100);
  const rest = santim % 100;
  return rest === 0 ? String(birr) : `${birr}.${String(rest).padStart(2, "0")}`;
}

/** A whole number within [min, max], or null. */
export function parseWholeNumber(value: unknown, min: number, max: number): number | null {
  const raw = str(value).trim();
  if (!/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
}

/** "Amharic, English, amharic" -> ["Amharic", "English"]. Duplicates (any case) dropped. */
export function parseList(value: unknown): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of str(value).split(/[,\n]/)) {
    const item = cleanText(part);
    const key = item.toLowerCase();
    if (item && !seen.has(key)) {
      seen.add(key);
      items.push(item);
    }
  }
  return items;
}

/** Accepts "+251911234567", "+251 91 123 4567" or "0911234567" (Ethiopian mobile). */
export function normalizePhone(value: unknown): string {
  const raw = str(value).trim().replace(/[\s().-]/g, "");
  if (/^0[79]\d{8}$/.test(raw)) return `+251${raw.slice(1)}`;
  return raw;
}

export function statusFilterFromParam(value: unknown): AdminStatusFilter | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return (STATUS_FILTERS as readonly unknown[]).includes(raw) ? (raw as AdminStatusFilter) : null;
}

/** A search box value from the query string, trimmed and capped. */
export function searchFromParam(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return cleanText(raw).slice(0, 80);
}

/* ------------------------------------------------------------------------- */
/* Worker form                                                               */
/* ------------------------------------------------------------------------- */

export type WorkerField =
  | "displayName"
  | "profession"
  | "categorySlug"
  | "location"
  | "yearsExperience"
  | "bio"
  | "skills"
  | "languages"
  | "availability"
  | "verificationStatus"
  | "unlockPrice"
  | "phone"
  | "isListed"
  | "photo";

export type WorkerErrorCode =
  | "required"
  | "tooLong"
  | "invalidNumber"
  | "priceRange"
  | "invalidChoice"
  | "tooMany"
  | "itemTooLong"
  | "invalidPhone"
  | "consentRequired"
  | "invalidLocation";

export type WorkerInput = {
  displayName: string;
  profession: string;
  categorySlug: string;
  location: string;
  locationSlug: string;
  yearsExperience: number;
  bio: string;
  skills: string[];
  languages: string[];
  availability: Availability;
  verificationStatus: VerificationStatus;
  unlockPriceSantim: number;
  consent: boolean;
  isListed: boolean;
  /** E.164, or "" for no number. */
  phoneE164: string;
};

/** The raw text of each field, to put back into the form after an error. */
export type WorkerFormValues = Record<
  | "displayName"
  | "profession"
  | "categorySlug"
  | "location"
  | "yearsExperience"
  | "bio"
  | "skills"
  | "languages"
  | "availability"
  | "verificationStatus"
  | "unlockPrice"
  | "phone",
  string
> & { consent: boolean; isListed: boolean };

type FieldSource = { get(name: string): unknown };

function checkbox(value: unknown): boolean {
  return value === true || value === "on" || value === "true";
}

/** Read the worker form (FormData or any `get`-able source) as raw strings. */
export function readWorkerForm(form: FieldSource): WorkerFormValues {
  return {
    displayName: str(form.get("displayName")),
    profession: str(form.get("profession")),
    categorySlug: str(form.get("categorySlug")),
    location: str(form.get("location")),
    yearsExperience: str(form.get("yearsExperience")),
    bio: str(form.get("bio")),
    skills: str(form.get("skills")),
    languages: str(form.get("languages")),
    availability: str(form.get("availability")),
    verificationStatus: str(form.get("verificationStatus")),
    unlockPrice: str(form.get("unlockPrice")),
    phone: str(form.get("phone")),
    consent: checkbox(form.get("consent")),
    isListed: checkbox(form.get("isListed")),
  };
}

/** Form values for an existing worker (the edit page). */
export function workerFormValues(worker: AdminWorkerDetail): WorkerFormValues {
  return {
    displayName: worker.displayName,
    profession: worker.profession,
    categorySlug: worker.categorySlug,
    location: worker.location,
    yearsExperience: String(worker.yearsExperience),
    bio: worker.bio,
    skills: worker.skills.join(", "),
    languages: worker.languages.join(", "),
    availability: worker.availability,
    verificationStatus: worker.verificationStatus,
    unlockPrice: santimToEtbInput(worker.unlockPriceSantim),
    phone: worker.phoneE164 ?? "",
    consent: worker.consentRecordedAt !== null,
    isListed: worker.isListed,
  };
}

/**
 * Validate the worker form. `categorySlugs` are the categories that exist, so
 * an unknown one is caught here with a clear message.
 */
export function validateWorkerForm(
  values: WorkerFormValues,
  categorySlugs: readonly string[],
): { input: WorkerInput | null; errors: Partial<Record<WorkerField, WorkerErrorCode>> } {
  const L = WORKER_LIMITS;
  const errors: Partial<Record<WorkerField, WorkerErrorCode>> = {};

  const displayName = cleanText(values.displayName);
  if (!displayName) errors.displayName = "required";
  else if (displayName.length > L.nameMax) errors.displayName = "tooLong";

  const profession = cleanText(values.profession);
  if (!profession) errors.profession = "required";
  else if (profession.length > L.professionMax) errors.profession = "tooLong";

  const categorySlug = values.categorySlug.trim();
  if (!categorySlug) errors.categorySlug = "required";
  else if (!categorySlugs.includes(categorySlug)) errors.categorySlug = "invalidChoice";

  const location = cleanText(values.location);
  const locationSlug = slugify(location);
  if (!location) errors.location = "required";
  else if (location.length > L.locationMax) errors.location = "tooLong";
  else if (!locationSlug) errors.location = "invalidLocation";

  const years = values.yearsExperience.trim() === "" ? 0 : parseWholeNumber(values.yearsExperience, 0, L.yearsMax);
  if (years === null) errors.yearsExperience = "invalidNumber";

  const bio = values.bio.trim();
  if (bio.length > L.bioMax) errors.bio = "tooLong";

  const skills = parseList(values.skills);
  if (skills.length > L.skillsMax) errors.skills = "tooMany";
  else if (skills.some((s) => s.length > L.listItemMax)) errors.skills = "itemTooLong";

  const languages = parseList(values.languages);
  if (languages.length > L.languagesMax) errors.languages = "tooMany";
  else if (languages.some((s) => s.length > L.listItemMax)) errors.languages = "itemTooLong";

  const availability = values.availability as Availability;
  if (!AVAILABILITIES.includes(availability)) errors.availability = "invalidChoice";

  const verificationStatus = values.verificationStatus as VerificationStatus;
  if (!VERIFICATION_STATUSES.includes(verificationStatus)) errors.verificationStatus = "invalidChoice";

  const price = values.unlockPrice.trim() === "" ? null : parseEtbToSantim(values.unlockPrice);
  if (values.unlockPrice.trim() === "") errors.unlockPrice = "required";
  else if (price === null) errors.unlockPrice = "invalidNumber";
  else if (price < L.priceMinSantim || price > L.priceMaxSantim) errors.unlockPrice = "priceRange";

  const phone = values.phone.trim() === "" ? "" : normalizePhone(values.phone);
  if (phone && !isE164(phone)) errors.phone = "invalidPhone";

  if (values.isListed && !values.consent) errors.isListed = "consentRequired";

  if (Object.keys(errors).length > 0) return { input: null, errors };

  return {
    input: {
      displayName,
      profession,
      categorySlug,
      location,
      locationSlug,
      yearsExperience: years ?? 0,
      bio,
      skills,
      languages,
      availability,
      verificationStatus,
      unlockPriceSantim: price ?? 0,
      consent: values.consent,
      isListed: values.isListed,
      phoneE164: phone,
    },
    errors,
  };
}

/* ------------------------------------------------------------------------- */
/* Category form                                                             */
/* ------------------------------------------------------------------------- */

export type CategoryField = "slug" | "name" | "sortOrder";

export function validateCategoryForm(input: {
  slug?: unknown;
  name: unknown;
  sortOrder: unknown;
  isActive: unknown;
}): {
  value: { slug: string; name: string; sortOrder: number; isActive: boolean } | null;
  errors: Partial<Record<CategoryField, WorkerErrorCode>>;
} {
  const errors: Partial<Record<CategoryField, WorkerErrorCode>> = {};
  const name = cleanText(input.name);
  if (!name) errors.name = "required";
  else if (name.length > CATEGORY_LIMITS.nameMax) errors.name = "tooLong";

  // Slug is only sent when creating; it is fixed afterwards because links use it.
  const slug = input.slug === undefined ? "" : str(input.slug).trim().toLowerCase() || slugify(name);
  if (input.slug !== undefined) {
    if (!slug) errors.slug = "required";
    else if (!isSlug(slug, CATEGORY_LIMITS.slugMax)) errors.slug = "invalidChoice";
  }

  const sortRaw = str(input.sortOrder).trim();
  const sortOrder = sortRaw === "" ? 0 : parseWholeNumber(sortRaw, 0, CATEGORY_LIMITS.sortOrderMax);
  if (sortOrder === null) errors.sortOrder = "invalidNumber";

  if (Object.keys(errors).length > 0) return { value: null, errors };
  return { value: { slug, name, sortOrder: sortOrder ?? 0, isActive: checkbox(input.isActive) }, errors };
}

/* ------------------------------------------------------------------------- */
/* Photos                                                                    */
/* ------------------------------------------------------------------------- */

/** Check an uploaded photo. Returns the file extension to store it under. */
export function checkPhoto(file: { type: string; size: number } | null):
  | { ok: true; ext: string }
  | { ok: false; error: "required" | "photoType" | "photoSize" } {
  if (!file || file.size === 0) return { ok: false, error: "required" };
  const ext = PHOTO_LIMITS.types[file.type];
  if (!ext) return { ok: false, error: "photoType" };
  if (file.size > PHOTO_LIMITS.maxBytes) return { ok: false, error: "photoSize" };
  return { ok: true, ext };
}

/** Storage path for a new photo: a fresh name each time, inside the worker's folder. */
export function photoPath(workerId: string, ext: string, random: string): string {
  const name = random.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 64) || "photo";
  return `workers/${workerId}/${name}.${ext}`;
}

/* ------------------------------------------------------------------------- */
/* Database errors                                                           */
/* ------------------------------------------------------------------------- */

export type AdminErrorKind =
  | "forbidden"
  | "notFound"
  | "hasPurchases"
  | "consentRequired"
  | "invalidPhone"
  | "duplicate"
  | "inUse"
  | "notCustomer"
  | "notRefundable"
  | "invalid"
  | "generic";

/** Map a Postgres / PostgREST error code to a message key. Details never reach the page. */
export function adminErrorKind(code: string | undefined): AdminErrorKind {
  switch (code) {
    case "42501":
      return "forbidden";
    case "P0002":
      return "notFound";
    case "DW001":
      return "hasPurchases";
    case "DW002":
      return "consentRequired";
    case "DW003":
      return "invalidPhone";
    case "DW004":
      return "notCustomer";
    case "DW005":
      return "notRefundable";
    case "23505":
      return "duplicate";
    case "23503":
      return "inUse";
    case "23514":
    case "22023":
    case "22P02":
      return "invalid";
    default:
      return "generic";
  }
}

/* ------------------------------------------------------------------------- */
/* Row mappers                                                               */
/* ------------------------------------------------------------------------- */

function asVerification(value: unknown): VerificationStatus {
  return VERIFICATION_STATUSES.includes(value as VerificationStatus) ? (value as VerificationStatus) : "pending";
}

function asAvailability(value: unknown): Availability {
  return AVAILABILITIES.includes(value as Availability) ? (value as Availability) : "flexible";
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Row returned by `admin_list_workers`. */
export type AdminWorkerListRow = {
  id: string;
  display_name: string;
  profession: string;
  category_slug: string;
  category_name: string;
  location: string;
  years_experience: number;
  verification_status: string;
  unlock_price_santim: number;
  photo_path: string | null;
  is_listed: boolean;
  has_phone: boolean;
  created_at: string;
  total_count: number | string;
};

export function workerListItemFromRow(row: AdminWorkerListRow): AdminWorkerListItem {
  return {
    id: row.id,
    displayName: row.display_name,
    profession: row.profession,
    categoryName: row.category_name,
    location: row.location,
    yearsExperience: num(row.years_experience),
    verificationStatus: asVerification(row.verification_status),
    unlockPriceSantim: num(row.unlock_price_santim),
    photoPath: row.photo_path,
    isListed: row.is_listed === true,
    hasPhone: row.has_phone === true,
    createdAt: row.created_at,
  };
}

/** Row returned by `admin_get_worker`. */
export type AdminWorkerDetailRow = {
  id: string;
  display_name: string;
  profession: string;
  category_slug: string;
  location: string;
  location_slug: string;
  years_experience: number;
  bio: string;
  skills: string[] | null;
  languages: string[] | null;
  availability: string;
  verification_status: string;
  unlock_price_santim: number;
  photo_path: string | null;
  is_listed: boolean;
  consent_recorded_at: string | null;
  phone_e164: string | null;
  purchase_count: number | string;
  created_at: string;
  updated_at: string;
};

export function workerDetailFromRow(row: AdminWorkerDetailRow): AdminWorkerDetail {
  return {
    id: row.id,
    displayName: row.display_name,
    profession: row.profession,
    categorySlug: row.category_slug,
    location: row.location,
    yearsExperience: num(row.years_experience),
    bio: row.bio ?? "",
    skills: row.skills ?? [],
    languages: row.languages ?? [],
    availability: asAvailability(row.availability),
    verificationStatus: asVerification(row.verification_status),
    unlockPriceSantim: num(row.unlock_price_santim),
    photoPath: row.photo_path,
    isListed: row.is_listed === true,
    consentRecordedAt: row.consent_recorded_at,
    phoneE164: row.phone_e164,
    purchaseCount: num(row.purchase_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Map the `admin_stats` JSON. Missing or malformed parts become zero / empty. */
export function statsFromJson(json: unknown): AdminStats {
  const o = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  return {
    totalWorkers: num(o.total_workers),
    listedWorkers: num(o.listed_workers),
    verifiedWorkers: num(o.verified_workers),
    pendingWorkers: num(o.pending_workers),
    activeCategories: num(o.active_categories),
    totalCustomers: num(o.total_customers),
    recentWorkers: list(o.recent_workers).map((w) => ({
      id: str(w.id),
      displayName: str(w.display_name),
      profession: str(w.profession),
      isListed: w.is_listed === true,
      verificationStatus: asVerification(w.verification_status),
      createdAt: str(w.created_at),
    })),
    recentPayments: list(o.recent_payments).map((p) => ({
      id: str(p.id),
      amountSantim: num(p.amount_santim),
      status: str(p.status),
      createdAt: str(p.created_at),
      workerName: typeof p.worker_name === "string" ? p.worker_name : null,
    })),
  };
}
