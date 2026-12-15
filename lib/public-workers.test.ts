import { test } from "node:test";
import assert from "node:assert/strict";
import {
  categoryCountArgs,
  countsFromRows,
  lastPage,
  searchRpcArgs,
  totalFromRows,
  workerPhotoPublicUrl,
  workerProfileFromRow,
  workerSummaryFromRow,
  type PublicWorkerProfileRow,
  type PublicWorkerRow,
} from "./public-workers.ts";
import { DEFAULT_SEARCH } from "./worker-search.ts";

const URL_BASE = "https://example.supabase.co";

const row: PublicWorkerRow = {
  id: "0b6f1f5e-8a7d-4c35-9a5e-2f1d7c3b9e10",
  display_name: "Hana G.",
  profession: "Chef",
  category_slug: "chefs",
  location: "Addis Ababa",
  location_slug: "addis-ababa",
  years_experience: 7,
  availability: "part-time",
  verification_status: "verified",
  unlock_price_santim: 7500,
  photo_path: "workers/abc/photo 1.jpg",
  total_count: "3",
};

test("workerSummaryFromRow maps columns and is never demo", () => {
  const w = workerSummaryFromRow(row, URL_BASE);
  assert.equal(w.displayName, "Hana G.");
  assert.equal(w.categorySlug, "chefs");
  assert.equal(w.unlockPriceSantim, 7500);
  assert.equal(w.availability, "part-time");
  assert.equal(workerSummaryFromRow({ ...row, availability: "weekends" }, URL_BASE).availability, "flexible");
  assert.equal(w.verificationStatus, "verified");
  assert.equal(w.isDemo, false);
  assert.equal(w.photoUrl, `${URL_BASE}/storage/v1/object/public/worker-photos/workers/abc/photo%201.jpg`);
  assert.ok(!("phone" in w) && !("phone_e164" in w));
});

test("unknown verification status falls back to pending, never verified", () => {
  assert.equal(workerSummaryFromRow({ ...row, verification_status: "weird" }, URL_BASE).verificationStatus, "pending");
});

test("workerPhotoPublicUrl handles missing and unsafe paths", () => {
  assert.equal(workerPhotoPublicUrl(URL_BASE, null), null);
  assert.equal(workerPhotoPublicUrl(URL_BASE, ""), null);
  assert.equal(workerPhotoPublicUrl(URL_BASE, "workers/../secret"), null);
  assert.equal(workerPhotoPublicUrl(URL_BASE, "/workers/a.jpg"), null);
  assert.equal(
    workerPhotoPublicUrl(`${URL_BASE}/`, "workers/a/b.webp"),
    `${URL_BASE}/storage/v1/object/public/worker-photos/workers/a/b.webp`,
  );
});

test("workerProfileFromRow maps details and needs a category", () => {
  const profileRow: PublicWorkerProfileRow = {
    id: row.id,
    display_name: row.display_name,
    profession: row.profession,
    location: row.location,
    location_slug: row.location_slug,
    years_experience: row.years_experience,
    verification_status: row.verification_status,
    unlock_price_santim: row.unlock_price_santim,
    photo_path: row.photo_path,
    bio: "Cooks Ethiopian and Italian food.",
    skills: ["Baking"],
    languages: null,
    availability: "live-in",
    categories: { slug: "chefs" },
  };
  const p = workerProfileFromRow(profileRow, URL_BASE);
  assert.ok(p);
  assert.equal(p.categorySlug, "chefs");
  assert.deepEqual(p.skills, ["Baking"]);
  assert.deepEqual(p.languages, []);
  assert.equal(p.availability, "live-in");
  assert.equal(workerProfileFromRow({ ...profileRow, availability: "x" }, URL_BASE)?.availability, "flexible");
  assert.equal(workerProfileFromRow({ ...profileRow, categories: null }, URL_BASE), null);
});

test("totalFromRows reads the window count", () => {
  assert.equal(totalFromRows([]), 0);
  assert.equal(totalFromRows([{ total_count: "25" }]), 25);
  assert.equal(totalFromRows([{ total_count: 4 }]), 4);
  assert.equal(totalFromRows([{ total_count: "nope" }]), 0);
});

test("searchRpcArgs turns a page into limit and offset", () => {
  const args = searchRpcArgs({
    ...DEFAULT_SEARCH,
    q: "chef",
    categories: ["chefs", "nannies"],
    verifiedOnly: true,
    minExperience: 5,
    availability: "live-in",
    page: 3,
    view: "list",
  });
  assert.deepEqual(args, {
    p_query: "chef",
    p_categories: ["chefs", "nannies"],
    p_location: null,
    p_verified_only: true,
    p_min_experience: 5,
    p_availability: "live-in",
    p_sort: "recommended",
    p_limit: 12,
    p_offset: 24,
  });
  assert.equal(searchRpcArgs(DEFAULT_SEARCH, 0).p_offset, 0);
  // No categories means all: null, not an empty array.
  assert.equal(searchRpcArgs(DEFAULT_SEARCH).p_categories, null);
});

test("categoryCountArgs leaves out categories, sort and paging", () => {
  const args = categoryCountArgs({ ...DEFAULT_SEARCH, categories: ["chefs"], location: "adama", sort: "price-low", page: 4 });
  assert.deepEqual(args, {
    p_query: "",
    p_location: "adama",
    p_verified_only: false,
    p_min_experience: 0,
    p_availability: null,
  });
});

test("countsFromRows keys counts by slug and turns bad counts into 0", () => {
  assert.deepEqual(
    countsFromRows([
      { category_slug: "chefs", worker_count: "3" },
      { category_slug: "nannies", worker_count: 0 },
      { category_slug: "drivers", worker_count: "x" },
    ]),
    { chefs: 3, nannies: 0, drivers: 0 },
  );
});

test("lastPage", () => {
  assert.equal(lastPage(0), 1);
  assert.equal(lastPage(12), 1);
  assert.equal(lastPage(13), 2);
});
