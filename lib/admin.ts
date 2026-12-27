/**
 * Pure helpers for the admin dashboard: form validation, money parsing, slugs
 * and mapping rows from the admin RPCs. No Supabase or Next.js imports, so
 * this file can be unit-tested directly.
 *
 * The database enforces the same rules again
 * (supabase/migrations/0015_admin_worker_management.sql and 0016); validation here only gives
 * admins clear, per-field messages.
 */

import { isE164 } from "./contact-unlock.ts";
import { missingToPublish, validateReview, type ReviewInput } from "./admin-workers.ts";
import { ADDIS_ABABA_SLUG, ADDIS_SUB_CITIES } from "./constants.ts";
import { cleanText, isSlug } from "./text.ts";
import type { Availability, VerificationStatus, WorkerProfile } from "../types/index.ts";

/** Items per page on the admin worker list. The database caps this at 100. */
export const ADMIN_PAGE_SIZE = 20;

/** Limits, matching the check constraints on public.workers and public.categories. */
export const WORKER_LIMITS = {
  nameMax: 80,
  professionMax: 80,
  specializationMax: 60,
  locationMax: 80,
  slugMax: 60,
  bioMax: 2000,
  yearsMax: 60,
  skillsMax: 20,
  languagesMax: 10,
  listItemMax: 40,
  fullNameMax: 120,
  emailMax: 254,
  areaMax: 80,
  neighborhoodMax: 80,
  noteMax: 500,
  photosMax: 5,
  /** 1 ETB to 1,000,000 ETB, in santim. */
  priceMinSantim: 100,
  priceMaxSantim: 100_000_000,
} as const;

export const CATEGORY_LIMITS = { nameMax: 60, slugMax: 60, sortOrderMax: 100_000 } as const;

export const AVAILABILITIES: readonly Availability[] = ["full-time", "part-time", "live-in", "flexible"];
export const VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  "pending",
  "verified",
  "rejected",
  "suspended",
];

/* ------------------------------------------------------------------------- */
/* Types                                                                     */
/* ------------------------------------------------------------------------- */

export type AdminWorkerListItem = {
  id: string;
  /** Shown as DW00123. Admin only. */
  workerNumber: number;
  displayName: string;
  profession: string;
  specialization: string | null;
  categorySlug: string;
  categoryName: string;
  location: string;
  yearsExperience: number;
  verificationStatus: VerificationStatus;
  unlockPriceSantim: number;
  /** The public copy of the main photo, or null while the worker is not public. */
  photoKey: string | null;
  /** The main photo; its private original needs a link from media-view-url. */
  mainPhotoId: string | null;
  isListed: boolean;
  /** When the worker was first published; null for a draft that never was. */
  firstPublishedAt: string | null;
  hasPhone: boolean;
  createdAt: string;
};

export type AdminWorkerPhoto = { id: string; isMain: boolean };

export type AdminWorkerDetail = {
  id: string;
  workerNumber: number;
  displayName: string;
  /** Admin only, like email and area. */
  fullName: string | null;
  email: string | null;
  profession: string;
  /** Public, shown under the profession. */
  specialization: string | null;
  categorySlug: string;
  categoryName: string;
  /** For admins only: the public site does not use subcategories yet. */
  subcategoryId: string | null;
  subcategoryName: string | null;
  location: string;
  /** Sub-city or area. Admin only. */
  area: string | null;
  /** Admin only. */
  neighborhood: string | null;
  yearsExperience: number;
  bio: string;
  skills: string[];
  languages: string[];
  availability: Availability;
  verificationStatus: VerificationStatus;
  /** The status a suspended worker goes back to. */
  suspendedFrom: VerificationStatus | null;
  unlockPriceSantim: number;
  /** The public copy of the main photo, or null while the worker is not public. */
  photoKey: string | null;
  photos: AdminWorkerPhoto[];
  isListed: boolean;
  firstPublishedAt: string | null;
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
  /** Only where the worker form needs them. */
  subcategories?: readonly { id: string; name: string; isActive: boolean }[];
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
  | "specialization"
  | "categorySlug"
  | "subcategoryId"
  | "location"
  | "yearsExperience"
  | "bio"
  | "skills"
  | "languages"
  | "availability"
  | "unlockPrice"
  | "phone"
  | "fullName"
  | "email"
  | "area"
  | "neighborhood"
  | "consent"
  | "decision"
  | "checks"
  | "note";

export type WorkerErrorCode =
  | "required"
  | "tooLong"
  | "invalidNumber"
  | "priceRange"
  | "invalidChoice"
  | "tooMany"
  | "itemTooLong"
  | "invalidPhone"
  | "invalidEmail"
  | "invalidLocation"
  | "invalidSubCity"
  | "neededToPublish"
  | "checksRequired"
  | "noteRequired";

export type WorkerInput = {
  displayName: string;
  profession: string;
  specialization: string;
  categorySlug: string;
  /** null for none. The database checks it belongs to the category (DW028). */
  subcategoryId: string | null;
  location: string;
  locationSlug: string;
  yearsExperience: number;
  bio: string;
  skills: string[];
  languages: string[];
  availability: Availability;
  unlockPriceSantim: number;
  consent: boolean;
  isListed: boolean;
  /** E.164, or "" for no number. */
  phoneE164: string;
  fullName: string;
  email: string;
  area: string;
  neighborhood: string;
  /** The first decision, only when creating. */
  review: ReviewInput | null;
};

/** The raw text of each field, to put back into the form after an error. */
export type WorkerFormValues = Record<
  | "displayName"
  | "profession"
  | "specialization"
  | "categorySlug"
  | "subcategoryId"
  | "location"
  | "yearsExperience"
  | "bio"
  | "skills"
  | "languages"
  | "availability"
  | "unlockPrice"
  | "phone"
  | "fullName"
  | "email"
  | "area"
  | "neighborhood",
  string
> & {
  consent: boolean;
  isListed: boolean;
  /** The first decision, read only when creating. */
  decision: string;
  checks: string[];
  note: string;
};

type FieldSource = { get(name: string): unknown; getAll(name: string): unknown[] };

function checkbox(value: unknown): boolean {
  return value === true || value === "on" || value === "true";
}

/** Read the worker form (FormData) as raw strings. */
export function readWorkerForm(form: FieldSource): WorkerFormValues {
  return {
    displayName: str(form.get("displayName")),
    profession: str(form.get("profession")),
    specialization: str(form.get("specialization")),
    categorySlug: str(form.get("categorySlug")),
    subcategoryId: str(form.get("subcategoryId")),
    location: str(form.get("location")),
    yearsExperience: str(form.get("yearsExperience")),
    bio: str(form.get("bio")),
    skills: str(form.get("skills")),
    languages: str(form.get("languages")),
    availability: str(form.get("availability")),
    unlockPrice: str(form.get("unlockPrice")),
    phone: str(form.get("phone")),
    fullName: str(form.get("fullName")),
    email: str(form.get("email")),
    area: str(form.get("area")),
    neighborhood: str(form.get("neighborhood")),
    consent: checkbox(form.get("consent")),
    isListed: checkbox(form.get("isListed")),
    decision: str(form.get("decision")),
    checks: form.getAll("checks").filter((c): c is string => typeof c === "string"),
    note: str(form.get("note")),
  };
}

/** Form values for an existing worker (the edit page). */
export function workerFormValues(worker: AdminWorkerDetail): WorkerFormValues {
  return {
    displayName: worker.displayName,
    profession: worker.profession,
    specialization: worker.specialization ?? "",
    categorySlug: worker.categorySlug,
    subcategoryId: worker.subcategoryId ?? "",
    location: worker.location,
    yearsExperience: String(worker.yearsExperience),
    bio: worker.bio,
    skills: worker.skills.join(", "),
    languages: worker.languages.join(", "),
    availability: worker.availability,
    unlockPrice: santimToEtbInput(worker.unlockPriceSantim),
    phone: worker.phoneE164 ?? "",
    fullName: worker.fullName ?? "",
    email: worker.email ?? "",
    area: worker.area ?? "",
    neighborhood: worker.neighborhood ?? "",
    consent: worker.consentRecordedAt !== null,
    isListed: worker.isListed,
    decision: "",
    checks: [],
    note: "",
  };
}

/**
 * Validate the worker form. `categorySlugs` are the categories that exist, so
 * an unknown one is caught here with a clear message. `cities` are the
 * allowed cities for a new worker, which may also carry a first decision;
 * null means editing, where a city or Addis Ababa sub-city from before the
 * lists may stay (the database refuses a new one, DW014) and the status is
 * never changed.
 */
export function validateWorkerForm(
  values: WorkerFormValues,
  categorySlugs: readonly string[],
  cities: readonly string[] | null,
): { input: WorkerInput | null; errors: Partial<Record<WorkerField, WorkerErrorCode>> } {
  const L = WORKER_LIMITS;
  const errors: Partial<Record<WorkerField, WorkerErrorCode>> = {};

  const displayName = cleanText(values.displayName);
  if (!displayName) errors.displayName = "required";
  else if (displayName.length > L.nameMax) errors.displayName = "tooLong";

  const profession = cleanText(values.profession);
  if (!profession) errors.profession = "required";
  else if (profession.length > L.professionMax) errors.profession = "tooLong";

  const specialization = cleanText(values.specialization);
  if (specialization.length > L.specializationMax) errors.specialization = "tooLong";

  const categorySlug = values.categorySlug.trim();
  if (!categorySlug) errors.categorySlug = "required";
  else if (!categorySlugs.includes(categorySlug)) errors.categorySlug = "invalidChoice";

  const subcategoryId = values.subcategoryId.trim().toLowerCase() || null;
  if (subcategoryId && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(subcategoryId)) errors.subcategoryId = "invalidChoice";

  const location = cleanText(values.location);
  const locationSlug = slugify(location);
  if (!location) errors.location = "required";
  else if (location.length > L.locationMax) errors.location = "tooLong";
  else if (!locationSlug) errors.location = "invalidLocation";
  else if (cities && !cities.includes(location)) errors.location = "invalidChoice";

  const area = cleanText(values.area);
  if (area.length > L.areaMax) errors.area = "tooLong";
  else if (cities && area && locationSlug === ADDIS_ABABA_SLUG && !isAddisSubCity(area)) {
    errors.area = "invalidSubCity";
  }

  const neighborhood = cleanText(values.neighborhood);
  if (neighborhood.length > L.neighborhoodMax) errors.neighborhood = "tooLong";

  const fullName = cleanText(values.fullName);
  if (fullName.length > L.fullNameMax) errors.fullName = "tooLong";

  const email = values.email.trim();
  if (email.length > L.emailMax) errors.email = "tooLong";
  else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "invalidEmail";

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

  const price = values.unlockPrice.trim() === "" ? null : parseEtbToSantim(values.unlockPrice);
  if (values.unlockPrice.trim() === "") errors.unlockPrice = "required";
  else if (price === null) errors.unlockPrice = "invalidNumber";
  else if (price < L.priceMinSantim || price > L.priceMaxSantim) errors.unlockPrice = "priceRange";

  const phone = values.phone.trim() === "" ? "" : normalizePhone(values.phone);
  if (phone && !isE164(phone)) errors.phone = "invalidPhone";

  if (values.isListed) {
    for (const item of missingToPublish({ phone, bio, skills, languages, consent: values.consent })) {
      errors[item] ??= "neededToPublish";
    }
  }

  let review: ReviewInput | null = null;
  if (cities && values.decision && values.decision !== "pending") {
    const checked = validateReview(values);
    review = checked.input;
    Object.assign(errors, checked.errors);
  }

  if (Object.keys(errors).length > 0) return { input: null, errors };

  return {
    input: {
      displayName,
      profession,
      specialization,
      categorySlug,
      subcategoryId,
      location,
      locationSlug,
      yearsExperience: years ?? 0,
      bio,
      skills,
      languages,
      availability,
      unlockPriceSantim: price ?? 0,
      consent: values.consent,
      isListed: values.isListed,
      phoneE164: phone,
      fullName,
      email,
      area,
      neighborhood,
      review,
    },
    errors,
  };
}

/** One of Addis Ababa's 11 sub-cities (the same list as private.addis_sub_cities()). */
export function isAddisSubCity(value: string): boolean {
  return (ADDIS_SUB_CITIES as readonly string[]).includes(value);
}

/**
 * The public profile of a worker as customers would see it, for the admin
 * preview (spec 0012). Only public fields: WorkerProfile has no phone, and
 * full name, email, area and neighborhood stay out. The photo is shown
 * separately, from the private original.
 */
export function previewProfileFromDetail(worker: AdminWorkerDetail): WorkerProfile {
  return {
    id: worker.id,
    displayName: worker.displayName,
    profession: worker.profession,
    specialization: worker.specialization,
    categorySlug: worker.categorySlug,
    location: worker.location,
    locationSlug: slugify(worker.location),
    yearsExperience: worker.yearsExperience,
    availability: worker.availability,
    verificationStatus: worker.verificationStatus,
    unlockPriceSantim: worker.unlockPriceSantim,
    photoUrl: null,
    isDemo: false,
    bio: worker.bio,
    skills: worker.skills,
    languages: worker.languages,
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
/* Database errors                                                           */
/* ------------------------------------------------------------------------- */

export type AdminErrorKind =
  | "forbidden"
  | "notFound"
  | "hasPurchases"
  | "consentRequired"
  | "invalidPhone"
  | "phoneHasBuyers"
  | "statusMove"
  | "notPublishable"
  | "tooManyPhotos"
  | "noteRequired"
  | "checksRequired"
  | "invalidSubCity"
  | "duplicate"
  | "inUse"
  | "notCustomer"
  | "notRefundable"
  | "photoNotForWorker"
  | "photoNeedsConsent"
  | "tooManyRows"
  | "recordLocked"
  | "issueSettled"
  | "notCheckable"
  | "staleVersion"
  | "priceLimits"
  | "alreadyAdmin"
  | "ownAccess"
  | "noSecondFactor"
  | "providerRefused"
  | "accountSuspended"
  | "wrongSubcategory"
  | "ticketState"
  | "fileNotReady"
  | "cannotHandle"
  | "tooManyTickets"
  | "notCustomersRecord"
  | "accountDeleted"
  | "tooManyRequests"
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
    case "DW006":
      return "photoNotForWorker";
    case "DW007":
      return "photoNeedsConsent";
    case "DW008":
      return "phoneHasBuyers";
    case "DW009":
      return "statusMove";
    case "DW010":
      return "notPublishable";
    case "DW011":
      return "tooManyPhotos";
    case "DW012":
      return "noteRequired";
    case "DW013":
      return "checksRequired";
    case "DW014":
      return "invalidSubCity";
    case "DW017":
      return "tooManyRows";
    case "DW018":
      return "recordLocked";
    case "DW019":
      return "issueSettled";
    case "DW020":
      return "notCheckable";
    case "DW021":
      return "staleVersion";
    case "DW022":
      return "priceLimits";
    case "DW023":
      return "alreadyAdmin";
    case "DW024":
      return "ownAccess";
    case "DW025":
      return "noSecondFactor";
    case "DW026":
      return "providerRefused";
    case "DW027":
      return "accountSuspended";
    case "DW028":
      return "wrongSubcategory";
    case "DW029":
      return "ticketState";
    case "DW030":
      return "fileNotReady";
    case "DW031":
      return "cannotHandle";
    case "DW032":
      return "tooManyTickets";
    case "DW033":
      return "notCustomersRecord";
    case "DW016":
      return "accountDeleted";
    case "PT429":
      return "tooManyRequests";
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
  worker_number: number | string;
  display_name: string;
  profession: string;
  specialization: string | null;
  category_slug: string;
  category_name: string;
  location: string;
  years_experience: number;
  verification_status: string;
  unlock_price_santim: number;
  photo_key: string | null;
  main_photo_id: string | null;
  is_listed: boolean;
  first_published_at: string | null;
  has_phone: boolean;
  created_at: string;
  total_count: number | string;
};

export function workerListItemFromRow(row: AdminWorkerListRow): AdminWorkerListItem {
  return {
    id: row.id,
    workerNumber: num(row.worker_number),
    displayName: row.display_name,
    profession: row.profession,
    specialization: row.specialization ?? null,
    categorySlug: row.category_slug,
    categoryName: row.category_name,
    location: row.location,
    yearsExperience: num(row.years_experience),
    verificationStatus: asVerification(row.verification_status),
    unlockPriceSantim: num(row.unlock_price_santim),
    photoKey: row.photo_key,
    mainPhotoId: row.main_photo_id,
    isListed: row.is_listed === true,
    firstPublishedAt: row.first_published_at ?? null,
    hasPhone: row.has_phone === true,
    createdAt: row.created_at,
  };
}

/** Row returned by `admin_get_worker`. */
export type AdminWorkerDetailRow = {
  id: string;
  worker_number: number | string;
  display_name: string;
  full_name: string | null;
  email: string | null;
  profession: string;
  specialization: string | null;
  category_slug: string;
  category_name: string;
  subcategory_id?: string | null;
  subcategory_name?: string | null;
  location: string;
  location_slug: string;
  area: string | null;
  neighborhood: string | null;
  years_experience: number;
  bio: string;
  skills: string[] | null;
  languages: string[] | null;
  availability: string;
  verification_status: string;
  suspended_from: string | null;
  unlock_price_santim: number;
  photo_key: string | null;
  photos: { id: string; is_main: boolean }[] | null;
  is_listed: boolean;
  first_published_at: string | null;
  consent_recorded_at: string | null;
  phone_e164: string | null;
  purchase_count: number | string;
  created_at: string;
  updated_at: string;
};

export function workerDetailFromRow(row: AdminWorkerDetailRow): AdminWorkerDetail {
  return {
    id: row.id,
    workerNumber: num(row.worker_number),
    displayName: row.display_name,
    fullName: row.full_name,
    email: row.email,
    profession: row.profession,
    specialization: row.specialization ?? null,
    categorySlug: row.category_slug,
    categoryName: row.category_name,
    subcategoryId: row.subcategory_id ?? null,
    subcategoryName: row.subcategory_name ?? null,
    location: row.location,
    area: row.area,
    neighborhood: row.neighborhood ?? null,
    yearsExperience: num(row.years_experience),
    bio: row.bio ?? "",
    skills: row.skills ?? [],
    languages: row.languages ?? [],
    availability: asAvailability(row.availability),
    verificationStatus: asVerification(row.verification_status),
    suspendedFrom: row.suspended_from === null ? null : asVerification(row.suspended_from),
    unlockPriceSantim: num(row.unlock_price_santim),
    photoKey: row.photo_key,
    photos: (row.photos ?? []).map((p) => ({ id: p.id, isMain: p.is_main === true })),
    isListed: row.is_listed === true,
    firstPublishedAt: row.first_published_at ?? null,
    consentRecordedAt: row.consent_recorded_at,
    phoneE164: row.phone_e164,
    purchaseCount: num(row.purchase_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
