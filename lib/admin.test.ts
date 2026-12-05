import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adminErrorKind,
  checkPhoto,
  normalizePhone,
  parseEtbToSantim,
  parseList,
  photoPath,
  readWorkerForm,
  santimToEtbInput,
  slugify,
  statsFromJson,
  statusFilterFromParam,
  validateCategoryForm,
  validateWorkerForm,
  workerDetailFromRow,
  workerFormValues,
  type AdminWorkerDetailRow,
  type WorkerFormValues,
} from "./admin.ts";

const CATEGORIES = ["drivers", "nannies"];

function form(overrides: Partial<WorkerFormValues> = {}): WorkerFormValues {
  return {
    displayName: "Abebe K.",
    profession: "Driver",
    categorySlug: "drivers",
    location: "Addis Ababa",
    yearsExperience: "6",
    bio: "Careful city driver.",
    skills: "Defensive driving, Manual",
    languages: "Amharic, English",
    availability: "full-time",
    verificationStatus: "verified",
    unlockPrice: "50",
    phone: "+251911234567",
    consent: true,
    isListed: true,
    ...overrides,
  };
}

test("parseEtbToSantim: whole birr, decimals and separators", () => {
  assert.equal(parseEtbToSantim("50"), 5000);
  assert.equal(parseEtbToSantim("49.5"), 4950);
  assert.equal(parseEtbToSantim("49.05"), 4905);
  assert.equal(parseEtbToSantim("1,250"), 125000);
  assert.equal(parseEtbToSantim(" 3 "), 300);
});

test("parseEtbToSantim: rejects non-amounts", () => {
  for (const bad of ["", "abc", "-5", "1.234", "1e3", "0x10", "5.", ".5", undefined, 5]) {
    assert.equal(parseEtbToSantim(bad), null, String(bad));
  }
});

test("santimToEtbInput round-trips", () => {
  for (const santim of [100, 5000, 4950, 4905, 100_000_000]) {
    assert.equal(parseEtbToSantim(santimToEtbInput(santim)), santim);
  }
  assert.equal(santimToEtbInput(4950), "49.50");
});

test("slugify", () => {
  assert.equal(slugify("Addis Ababa"), "addis-ababa");
  assert.equal(slugify("  Bahir  Dar!! "), "bahir-dar");
  assert.equal(slugify("Café Crème"), "cafe-creme");
  assert.equal(slugify("አዲስ አበባ"), "");
  assert.equal(slugify("a".repeat(70)).length, 60);
});

test("parseList trims and drops duplicates in any case", () => {
  assert.deepEqual(parseList("Amharic, english,  English ,,Oromo"), ["Amharic", "english", "Oromo"]);
  assert.deepEqual(parseList(""), []);
});

test("normalizePhone accepts local Ethiopian mobile numbers", () => {
  assert.equal(normalizePhone("0911 23 45 67"), "+251911234567");
  assert.equal(normalizePhone("+251 91 123 4567"), "+251911234567");
  assert.equal(normalizePhone("0711234567"), "+251711234567");
  assert.equal(normalizePhone("12345"), "12345");
});

test("validateWorkerForm: valid input", () => {
  const { input, errors } = validateWorkerForm(form(), CATEGORIES);
  assert.deepEqual(errors, {});
  assert.ok(input);
  assert.equal(input.locationSlug, "addis-ababa");
  assert.equal(input.unlockPriceSantim, 5000);
  assert.equal(input.yearsExperience, 6);
  assert.deepEqual(input.skills, ["Defensive driving", "Manual"]);
  assert.equal(input.phoneE164, "+251911234567");
});

test("validateWorkerForm: empty phone means no number", () => {
  const { input } = validateWorkerForm(form({ phone: "  " }), CATEGORIES);
  assert.equal(input?.phoneE164, "");
});

test("validateWorkerForm: listing needs consent", () => {
  const { input, errors } = validateWorkerForm(form({ consent: false, isListed: true }), CATEGORIES);
  assert.equal(input, null);
  assert.equal(errors.isListed, "consentRequired");
  assert.ok(validateWorkerForm(form({ consent: false, isListed: false }), CATEGORIES).input);
});

test("validateWorkerForm: field errors", () => {
  const { input, errors } = validateWorkerForm(
    form({
      displayName: " ",
      profession: "x".repeat(81),
      categorySlug: "pilots",
      location: "!!!",
      yearsExperience: "61",
      availability: "weekends",
      verificationStatus: "approved",
      unlockPrice: "0.5",
      phone: "12345",
      skills: Array.from({ length: 21 }, (_, i) => `s${i}`).join(","),
    }),
    CATEGORIES,
  );
  assert.equal(input, null);
  assert.deepEqual(errors, {
    displayName: "required",
    profession: "tooLong",
    categorySlug: "invalidChoice",
    location: "invalidLocation",
    yearsExperience: "invalidNumber",
    skills: "tooMany",
    availability: "invalidChoice",
    verificationStatus: "invalidChoice",
    unlockPrice: "priceRange",
    phone: "invalidPhone",
  });
});

test("validateWorkerForm: price bounds and missing price", () => {
  assert.equal(validateWorkerForm(form({ unlockPrice: "" }), CATEGORIES).errors.unlockPrice, "required");
  assert.equal(validateWorkerForm(form({ unlockPrice: "free" }), CATEGORIES).errors.unlockPrice, "invalidNumber");
  assert.equal(validateWorkerForm(form({ unlockPrice: "1000001" }), CATEGORIES).errors.unlockPrice, "priceRange");
  assert.equal(validateWorkerForm(form({ unlockPrice: "1" }), CATEGORIES).input?.unlockPriceSantim, 100);
});

test("readWorkerForm reads checkboxes and missing fields", () => {
  const data = new Map<string, string>([["displayName", "A"], ["consent", "on"]]);
  const values = readWorkerForm({ get: (k) => data.get(k) ?? null });
  assert.equal(values.displayName, "A");
  assert.equal(values.profession, "");
  assert.equal(values.consent, true);
  assert.equal(values.isListed, false);
});

const detailRow: AdminWorkerDetailRow = {
  id: "3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c",
  display_name: "Abebe K.",
  profession: "Driver",
  category_slug: "drivers",
  location: "Addis Ababa",
  location_slug: "addis-ababa",
  years_experience: 6,
  bio: "",
  skills: null,
  languages: ["Amharic"],
  availability: "full-time",
  verification_status: "verified",
  unlock_price_santim: 4950,
  photo_path: null,
  is_listed: true,
  consent_recorded_at: "2026-12-01T09:00:00Z",
  phone_e164: null,
  purchase_count: "2",
  created_at: "2026-12-01T09:00:00Z",
  updated_at: "2026-12-01T09:00:00Z",
};

test("workerDetailFromRow and workerFormValues", () => {
  const worker = workerDetailFromRow(detailRow);
  assert.equal(worker.purchaseCount, 2);
  assert.deepEqual(worker.skills, []);
  const values = workerFormValues(worker);
  assert.equal(values.unlockPrice, "49.50");
  assert.equal(values.phone, "");
  assert.equal(values.consent, true);
  // The form an admin gets back validates unchanged.
  assert.ok(validateWorkerForm(values, CATEGORIES).input);
});

test("validateCategoryForm", () => {
  assert.deepEqual(validateCategoryForm({ slug: "", name: "House Cleaners", sortOrder: "", isActive: "on" }).value, {
    slug: "house-cleaners",
    name: "House Cleaners",
    sortOrder: 0,
    isActive: true,
  });
  assert.equal(validateCategoryForm({ slug: "Bad Slug", name: "X", sortOrder: "1", isActive: null }).errors.slug, "invalidChoice");
  assert.equal(validateCategoryForm({ name: "", sortOrder: "-1", isActive: null }).errors.name, "required");
  assert.equal(validateCategoryForm({ name: "X", sortOrder: "-1", isActive: null }).errors.sortOrder, "invalidNumber");
  // Editing: no slug sent, so none is checked.
  assert.equal(validateCategoryForm({ name: "X", sortOrder: "5", isActive: null }).value?.isActive, false);
});

test("checkPhoto and photoPath", () => {
  assert.deepEqual(checkPhoto({ type: "image/png", size: 1000 }), { ok: true, ext: "png" });
  assert.deepEqual(checkPhoto({ type: "image/gif", size: 1000 }), { ok: false, error: "photoType" });
  assert.deepEqual(checkPhoto({ type: "image/jpeg", size: 3 * 1024 * 1024 }), { ok: false, error: "photoSize" });
  assert.deepEqual(checkPhoto({ type: "", size: 0 }), { ok: false, error: "required" });
  assert.deepEqual(checkPhoto(null), { ok: false, error: "required" });
  assert.equal(photoPath("abc", "jpg", "A1B2-c3"), "workers/abc/a1b2-c3.jpg");
  assert.match(photoPath("abc", "jpg", "../../x"), /^workers\/abc\/x\.jpg$/);
});

test("statusFilterFromParam", () => {
  assert.equal(statusFilterFromParam("hidden"), "hidden");
  assert.equal(statusFilterFromParam(["verified"]), "verified");
  assert.equal(statusFilterFromParam("deleted"), null);
  assert.equal(statusFilterFromParam(undefined), null);
});

test("adminErrorKind", () => {
  assert.equal(adminErrorKind("DW001"), "hasPurchases");
  assert.equal(adminErrorKind("DW004"), "notCustomer");
  assert.equal(adminErrorKind("23505"), "duplicate");
  assert.equal(adminErrorKind("23503"), "inUse");
  assert.equal(adminErrorKind("XX000"), "generic");
  assert.equal(adminErrorKind(undefined), "generic");
});

test("statsFromJson tolerates missing parts", () => {
  const stats = statsFromJson({
    total_workers: 3,
    listed_workers: "2",
    recent_payments: [{ id: "p", amount_santim: 5000, status: "succeeded", created_at: "x", worker_name: null }],
  });
  assert.equal(stats.totalWorkers, 3);
  assert.equal(stats.listedWorkers, 2);
  assert.equal(stats.totalCustomers, 0);
  assert.deepEqual(stats.recentWorkers, []);
  assert.equal(stats.recentPayments[0].workerName, null);
  assert.equal(statsFromJson(null).totalWorkers, 0);
});
