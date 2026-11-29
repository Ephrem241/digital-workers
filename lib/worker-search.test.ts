import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkerSummary } from "../types/index.ts";
import {
  DEFAULT_SEARCH,
  browseHref,
  filterAndSortWorkers,
  hasActiveFilters,
  paginate,
  parseWorkerSearchParams,
} from "./worker-search.ts";

const known = { categories: ["nannies", "drivers"], locations: ["addis-ababa", "adama"] };

function worker(over: Partial<WorkerSummary> & { id: string }): WorkerSummary {
  return {
    displayName: "Test W.",
    profession: "Nanny",
    categorySlug: "nannies",
    location: "Addis Ababa",
    locationSlug: "addis-ababa",
    yearsExperience: 1,
    verificationStatus: "verified",
    unlockPriceSantim: 5000,
    photoUrl: null,
    isDemo: true,
    ...over,
  };
}

test("parse: empty params give defaults", () => {
  assert.deepEqual(parseWorkerSearchParams({}, known), DEFAULT_SEARCH);
});

test("parse: valid values are kept, query is trimmed and collapsed", () => {
  const p = parseWorkerSearchParams(
    { q: "  baby   sitter ", category: "nannies", location: "adama", verified: "1", sort: "price-low", page: "2" },
    known,
  );
  assert.deepEqual(p, {
    q: "baby sitter",
    category: "nannies",
    location: "adama",
    verifiedOnly: true,
    sort: "price-low",
    page: 2,
  });
});

test("parse: unknown or malformed values are ignored", () => {
  const p = parseWorkerSearchParams(
    { category: "hackers", location: "mars", verified: "yes", sort: "drop table", page: "-3" },
    known,
  );
  assert.deepEqual(p, DEFAULT_SEARCH);
  assert.equal(parseWorkerSearchParams({ page: "1.5" }, known).page, 1);
  assert.equal(parseWorkerSearchParams({ page: "abc" }, known).page, 1);
});

test("parse: arrays use the first value and long queries are cut", () => {
  const p = parseWorkerSearchParams({ q: ["a".repeat(500), "b"], category: ["drivers", "nannies"] }, known);
  assert.equal(p.q.length, 100);
  assert.equal(p.category, "drivers");
});

test("hasActiveFilters ignores sort and page", () => {
  assert.equal(hasActiveFilters({ ...DEFAULT_SEARCH, sort: "experience", page: 3 }), false);
  assert.equal(hasActiveFilters({ ...DEFAULT_SEARCH, verifiedOnly: true }), true);
});

const workers = [
  worker({ id: "a", displayName: "Mekdes T.", yearsExperience: 4, unlockPriceSantim: 5000 }),
  worker({ id: "b", displayName: "Daniel M.", profession: "Driver", categorySlug: "drivers", locationSlug: "adama", verificationStatus: "pending", yearsExperience: 9, unlockPriceSantim: 7500 }),
  worker({ id: "c", displayName: "Samuel F.", profession: "Driver", categorySlug: "drivers", yearsExperience: 12, unlockPriceSantim: 4000 }),
  worker({ id: "d", displayName: "Hidden R.", verificationStatus: "rejected" }),
  worker({ id: "e", displayName: "Hidden S.", verificationStatus: "suspended" }),
];
const ids = (ws: WorkerSummary[]) => ws.map((w) => w.id);

test("filter: rejected and suspended workers are never listed", () => {
  assert.deepEqual(ids(filterAndSortWorkers(workers, DEFAULT_SEARCH)).sort(), ["a", "b", "c"]);
});

test("filter: category, location and verified-only", () => {
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, category: "drivers" })).sort(), ["b", "c"]);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, location: "adama" })), ["b"]);
  assert.deepEqual(
    ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, category: "drivers", verifiedOnly: true })),
    ["c"],
  );
});

test("filter: query matches name, profession or category name, case-insensitively", () => {
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, q: "mekdes" })), ["a"]);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, q: "DRIVER" })).sort(), ["b", "c"]);
  const names = { nannies: "Nannies", drivers: "Drivers" };
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, q: "nannies" }, names)), ["a"]);
  // Every term must match.
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, q: "driver samuel" })), ["c"]);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, q: "plumber" })), []);
});

test("sort: recommended puts verified first, then experience", () => {
  assert.deepEqual(ids(filterAndSortWorkers(workers, DEFAULT_SEARCH)), ["c", "a", "b"]);
});

test("sort: experience and price", () => {
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, sort: "experience" })), ["c", "b", "a"]);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, sort: "price-low" })), ["c", "a", "b"]);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, sort: "price-high" })), ["b", "a", "c"]);
});

test("filter does not mutate its input", () => {
  const copy = [...workers];
  filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, sort: "price-high" });
  assert.deepEqual(workers, copy);
});

test("paginate: slices pages and clamps out-of-range pages", () => {
  const items = Array.from({ length: 25 }, (_, i) => i);
  assert.deepEqual(paginate(items, 1, 10), { items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], total: 25, page: 1, totalPages: 3 });
  assert.deepEqual(paginate(items, 3, 10).items, [20, 21, 22, 23, 24]);
  assert.equal(paginate(items, 99, 10).page, 3);
  assert.deepEqual(paginate([], 1, 10), { items: [], total: 0, page: 1, totalPages: 1 });
});

test("browseHref: omits defaults and resets page when a filter changes", () => {
  assert.equal(browseHref(DEFAULT_SEARCH), "/browse");
  const p = { ...DEFAULT_SEARCH, q: "nanny care", category: "nannies", page: 3 };
  assert.equal(browseHref(p), "/browse?q=nanny+care&category=nannies&page=3");
  assert.equal(browseHref(p, { page: 4 }), "/browse?q=nanny+care&category=nannies&page=4");
  assert.equal(browseHref(p, { category: null }), "/browse?q=nanny+care");
  assert.equal(
    browseHref({ ...DEFAULT_SEARCH, verifiedOnly: true, sort: "experience", location: "adama" }),
    "/browse?location=adama&verified=1&sort=experience",
  );
});
