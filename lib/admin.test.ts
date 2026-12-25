import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADDIS_SUB_CITIES } from "./constants.ts";
import {
  adminErrorKind,
  normalizePhone,
  parseEtbToSantim,
  parseList,
  previewProfileFromDetail,
  readWorkerForm,
  santimToEtbInput,
  slugify,
  validateCategoryForm,
  validateWorkerForm,
  workerDetailFromRow,
  workerFormValues,
  type AdminWorkerDetailRow,
  type WorkerFormValues,
} from "./admin.ts";

const CATEGORIES = ["drivers", "nannies"];
const CITIES = ["Addis Ababa", "Adama"];

function form(overrides: Partial<WorkerFormValues> = {}): WorkerFormValues {
  return {
    displayName: "Abebe K.",
    profession: "Driver",
    specialization: "",
    categorySlug: "drivers",
    subcategoryId: "",
    location: "Addis Ababa",
    yearsExperience: "6",
    bio: "Careful city driver.",
    skills: "Defensive driving, Manual",
    languages: "Amharic, English",
    availability: "full-time",
    unlockPrice: "50",
    phone: "+251911234567",
    fullName: "",
    email: "",
    area: "",
    neighborhood: "",
    consent: true,
    isListed: true,
    decision: "",
    checks: [],
    note: "",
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
  const { input, errors } = validateWorkerForm(form(), CATEGORIES, CITIES);
  assert.deepEqual(errors, {});
  assert.ok(input);
  assert.equal(input.locationSlug, "addis-ababa");
  assert.equal(input.unlockPriceSantim, 5000);
  assert.equal(input.yearsExperience, 6);
  assert.deepEqual(input.skills, ["Defensive driving", "Manual"]);
  assert.equal(input.phoneE164, "+251911234567");
});

test("validateWorkerForm: empty phone means no number, on a draft", () => {
  const { input } = validateWorkerForm(form({ phone: "  ", isListed: false }), CATEGORIES, CITIES);
  assert.equal(input?.phoneE164, "");
});

test("validateWorkerForm: publishing names every missing item, a draft needs none", () => {
  const empty = { phone: "", bio: " ", skills: "", languages: "", consent: false };
  const { input, errors } = validateWorkerForm(form({ ...empty, isListed: true }), CATEGORIES, CITIES);
  assert.equal(input, null);
  assert.deepEqual(errors, {
    phone: "neededToPublish",
    bio: "neededToPublish",
    skills: "neededToPublish",
    languages: "neededToPublish",
    consent: "neededToPublish",
  });
  assert.ok(validateWorkerForm(form({ ...empty, isListed: false }), CATEGORIES, CITIES).input);
});

test("validateWorkerForm: a wrong phone number keeps its own message", () => {
  assert.equal(validateWorkerForm(form({ phone: "123" }), CATEGORIES, CITIES).errors.phone, "invalidPhone");
});

test("validateWorkerForm: a new worker needs a city from the list, an edit may keep an old one", () => {
  assert.equal(validateWorkerForm(form({ location: "Jimma" }), CATEGORIES, CITIES).errors.location, "invalidChoice");
  assert.equal(validateWorkerForm(form({ location: "Jimma" }), CATEGORIES, null).input?.locationSlug, "jimma");
});

test("validateWorkerForm: private details", () => {
  const ok = validateWorkerForm(form({ fullName: " Abebe  Kebede ", email: " a@b.et ", area: "Bole" }), CATEGORIES, CITIES);
  assert.equal(ok.input?.fullName, "Abebe Kebede");
  assert.equal(ok.input?.email, "a@b.et");
  assert.equal(ok.input?.area, "Bole");
  const bad = validateWorkerForm(form({ fullName: "x".repeat(121), email: "nope", area: "x".repeat(81) }), CATEGORIES, CITIES);
  assert.deepEqual(bad.errors, { area: "tooLong", fullName: "tooLong", email: "invalidEmail" });
});

test("validateWorkerForm: first decision only when creating", () => {
  const verified = { decision: "verified", checks: ["id_seen", "phone_confirmed", "made_up"] };
  assert.deepEqual(validateWorkerForm(form(verified), CATEGORIES, CITIES).input?.review, {
    decision: "verified",
    checks: ["id_seen", "phone_confirmed"],
    note: "",
  });
  assert.equal(validateWorkerForm(form({ decision: "verified" }), CATEGORIES, CITIES).errors.checks, "checksRequired");
  assert.equal(validateWorkerForm(form({ decision: "rejected" }), CATEGORIES, CITIES).errors.note, "noteRequired");
  assert.equal(validateWorkerForm(form({ decision: "suspended" }), CATEGORIES, CITIES).errors.decision, "invalidChoice");
  assert.equal(validateWorkerForm(form({ decision: "pending" }), CATEGORIES, CITIES).input?.review, null);
  // An edit ignores a decision sent by hand.
  assert.equal(validateWorkerForm(form(verified), CATEGORIES, null).input?.review, null);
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
      unlockPrice: "0.5",
      phone: "12345",
      skills: Array.from({ length: 21 }, (_, i) => `s${i}`).join(","),
    }),
    CATEGORIES,
    CITIES,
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
    unlockPrice: "priceRange",
    phone: "invalidPhone",
  });
});

test("validateWorkerForm: price bounds and missing price", () => {
  assert.equal(validateWorkerForm(form({ unlockPrice: "" }), CATEGORIES, CITIES).errors.unlockPrice, "required");
  assert.equal(validateWorkerForm(form({ unlockPrice: "free" }), CATEGORIES, CITIES).errors.unlockPrice, "invalidNumber");
  assert.equal(validateWorkerForm(form({ unlockPrice: "1000001" }), CATEGORIES, CITIES).errors.unlockPrice, "priceRange");
  assert.equal(validateWorkerForm(form({ unlockPrice: "1" }), CATEGORIES, CITIES).input?.unlockPriceSantim, 100);
});

test("readWorkerForm reads checkboxes and missing fields", () => {
  const data = new Map<string, string>([["displayName", "A"], ["consent", "on"]]);
  const values = readWorkerForm({ get: (k) => data.get(k) ?? null, getAll: () => [] });
  assert.equal(values.displayName, "A");
  assert.equal(values.profession, "");
  assert.equal(values.consent, true);
  assert.equal(values.isListed, false);
});

const detailRow: AdminWorkerDetailRow = {
  id: "3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c",
  worker_number: "123",
  display_name: "Abebe K.",
  full_name: "Abebe Kebede",
  email: null,
  profession: "Driver",
  specialization: "Airport runs",
  category_slug: "drivers",
  category_name: "Drivers",
  location: "Addis Ababa",
  location_slug: "addis-ababa",
  area: null,
  neighborhood: "Near the market",
  years_experience: 6,
  bio: "",
  skills: null,
  languages: ["Amharic"],
  availability: "full-time",
  verification_status: "suspended",
  suspended_from: "verified",
  unlock_price_santim: 4950,
  photo_key: null,
  photos: [{ id: "p1", is_main: true }],
  is_listed: true,
  first_published_at: "2026-12-02T09:00:00Z",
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
  assert.equal(worker.workerNumber, 123);
  assert.equal(worker.suspendedFrom, "verified");
  assert.deepEqual(worker.photos, [{ id: "p1", isMain: true }]);
  const values = workerFormValues(worker);
  assert.equal(values.unlockPrice, "49.50");
  assert.equal(values.phone, "");
  assert.equal(values.fullName, "Abebe Kebede");
  assert.equal(values.consent, true);
  assert.equal(worker.firstPublishedAt, "2026-12-02T09:00:00Z");
  assert.equal(values.specialization, "Airport runs");
  assert.equal(values.neighborhood, "Near the market");
  // A draft an admin gets back validates unchanged.
  assert.ok(validateWorkerForm({ ...values, isListed: false }, CATEGORIES, null).input);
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

test("adminErrorKind", () => {
  assert.equal(adminErrorKind("DW001"), "hasPurchases");
  assert.equal(adminErrorKind("DW004"), "notCustomer");
  assert.equal(adminErrorKind("DW006"), "photoNotForWorker");
  assert.equal(adminErrorKind("DW007"), "photoNeedsConsent");
  assert.equal(adminErrorKind("DW008"), "phoneHasBuyers");
  assert.equal(adminErrorKind("DW010"), "notPublishable");
  assert.equal(adminErrorKind("DW013"), "checksRequired");
  assert.equal(adminErrorKind("23505"), "duplicate");
  assert.equal(adminErrorKind("23503"), "inUse");
  assert.equal(adminErrorKind("XX000"), "generic");
  assert.equal(adminErrorKind(undefined), "generic");
});

test("validateWorkerForm: specialization and neighborhood (spec 0012)", () => {
  const ok = validateWorkerForm(
    form({ specialization: "  Newborn   care ", neighborhood: " Near the market " }),
    CATEGORIES,
    CITIES,
  );
  assert.equal(ok.input?.specialization, "Newborn care");
  assert.equal(ok.input?.neighborhood, "Near the market");
  assert.equal(validateWorkerForm(form(), CATEGORIES, CITIES).input?.specialization, "");
  const bad = validateWorkerForm(
    form({ specialization: "x".repeat(61), neighborhood: "x".repeat(81) }),
    CATEGORIES,
    CITIES,
  );
  assert.deepEqual(bad.errors, { specialization: "tooLong", neighborhood: "tooLong" });
  assert.ok(validateWorkerForm(form({ specialization: "x".repeat(60) }), CATEGORIES, CITIES).input);
});

test("validateWorkerForm: Addis Ababa sub-cities", () => {
  assert.equal(validateWorkerForm(form({ area: "Yeka" }), CATEGORIES, CITIES).input?.area, "Yeka");
  assert.equal(validateWorkerForm(form({ area: "Somewhere" }), CATEGORIES, CITIES).errors.area, "invalidSubCity");
  // Another city takes free text.
  assert.ok(validateWorkerForm(form({ location: "Adama", area: "Somewhere" }), CATEGORIES, CITIES).input);
  // Editing: an older value may stay; the database refuses a new one (DW014).
  assert.ok(validateWorkerForm(form({ area: "Somewhere" }), CATEGORIES, null).input);
  assert.ok(validateWorkerForm(form({ area: "" }), CATEGORIES, CITIES).input);
  assert.equal(adminErrorKind("DW014"), "invalidSubCity");
});

test("the sub-city list matches private.addis_sub_cities() in migration 0016", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0016_worker_form_completion.sql", import.meta.url), "utf8");
  const body = /function private\.addis_sub_cities\(\)[\s\S]*?array\[([\s\S]*?)\]::text\[\]/.exec(sql)?.[1] ?? "";
  const inSql = [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(inSql, [...ADDIS_SUB_CITIES]);
});

test("previewProfileFromDetail: public fields only", () => {
  const worker = { ...workerDetailFromRow(detailRow), phoneE164: "+251911234567", area: "Bole", email: "a@b.et" };
  const profile = previewProfileFromDetail(worker);
  assert.equal(profile.specialization, "Airport runs");
  assert.equal(profile.locationSlug, "addis-ababa");
  assert.equal(profile.photoUrl, null);
  const text = JSON.stringify(profile);
  for (const secret of ["+251911234567", "Abebe Kebede", "a@b.et", "Near the market", "Bole"]) {
    assert.ok(!text.includes(secret), secret);
  }
});
