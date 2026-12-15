import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkerSummary } from "../types/index.ts";
import {
  DEFAULT_SEARCH,
  activeFilterCount,
  browseHref,
  countByCategory,
  filterAndSortWorkers,
  hasActiveFilters,
  paginate,
  parseWorkerSearchParams,
  resultRange,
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
    availability: "flexible",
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
    {
      q: "  baby   sitter ",
      category: "nannies",
      location: "adama",
      verified: "1",
      exp: "5",
      availability: "live-in",
      sort: "price-low",
      page: "2",
      view: "list",
    },
    known,
  );
  assert.deepEqual(p, {
    q: "baby sitter",
    categories: ["nannies"],
    location: "adama",
    verifiedOnly: true,
    minExperience: 5,
    availability: "live-in",
    sort: "price-low",
    page: 2,
    view: "list",
  });
});

test("parse: unknown or malformed values are ignored", () => {
  const p = parseWorkerSearchParams(
    {
      category: "hackers",
      location: "mars",
      verified: "yes",
      exp: "7",
      availability: "weekends",
      sort: "drop table",
      page: "-3",
      view: "table",
    },
    known,
  );
  assert.deepEqual(p, DEFAULT_SEARCH);
  for (const exp of ["", "-1", "3.0", " 3", "1e1", "0"]) {
    assert.equal(parseWorkerSearchParams({ exp }, known).minExperience, 0, exp);
  }
  assert.equal(parseWorkerSearchParams({ page: "1.5" }, known).page, 1);
  assert.equal(parseWorkerSearchParams({ page: "abc" }, known).page, 1);
});

test("parse: arrays use the first value and long queries are cut", () => {
  const p = parseWorkerSearchParams({ q: ["a".repeat(500), "b"], sort: ["experience", "price-low"] }, known);
  assert.equal(p.q.length, 100);
  assert.equal(p.sort, "experience");
});

test("parse: repeated categories keep known slugs once, in URL order", () => {
  const p = parseWorkerSearchParams({ category: ["drivers", "bogus", "nannies", "drivers"] }, known);
  assert.deepEqual(p.categories, ["drivers", "nannies"]);
});

test("hasActiveFilters and activeFilterCount ignore sort, page and view", () => {
  assert.equal(hasActiveFilters({ ...DEFAULT_SEARCH, sort: "experience", page: 3, view: "list" }), false);
  assert.equal(hasActiveFilters({ ...DEFAULT_SEARCH, verifiedOnly: true }), true);
  assert.equal(hasActiveFilters({ ...DEFAULT_SEARCH, minExperience: 1 }), true);
  assert.equal(hasActiveFilters({ ...DEFAULT_SEARCH, availability: "flexible" }), true);
  assert.equal(
    activeFilterCount({ ...DEFAULT_SEARCH, q: "x", categories: ["a", "b"], location: "adama", verifiedOnly: true, minExperience: 3, availability: "live-in" }),
    7,
  );
});

const workers = [
  worker({ id: "a", displayName: "Mekdes T.", yearsExperience: 4, unlockPriceSantim: 5000, availability: "live-in" }),
  worker({ id: "b", displayName: "Daniel M.", profession: "Driver", categorySlug: "drivers", locationSlug: "adama", verificationStatus: "pending", yearsExperience: 9, unlockPriceSantim: 7500, availability: "full-time" }),
  worker({ id: "c", displayName: "Samuel F.", profession: "Driver", categorySlug: "drivers", yearsExperience: 12, unlockPriceSantim: 4000 }),
  worker({ id: "d", displayName: "Hidden R.", verificationStatus: "rejected" }),
  worker({ id: "e", displayName: "Hidden S.", verificationStatus: "suspended" }),
];
const ids = (ws: WorkerSummary[]) => ws.map((w) => w.id);

test("filter: rejected and suspended workers are never listed", () => {
  assert.deepEqual(ids(filterAndSortWorkers(workers, DEFAULT_SEARCH)).sort(), ["a", "b", "c"]);
});

test("filter: categories, location and verified-only", () => {
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, categories: ["drivers"] })).sort(), ["b", "c"]);
  assert.deepEqual(
    ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, categories: ["drivers", "nannies"] })).sort(),
    ["a", "b", "c"],
  );
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, categories: ["chefs"] })), []);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, location: "adama" })), ["b"]);
  assert.deepEqual(
    ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, categories: ["drivers"], verifiedOnly: true })),
    ["c"],
  );
});

test("filter: minimum experience and availability", () => {
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, minExperience: 5 })).sort(), ["b", "c"]);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, minExperience: 10 })), ["c"]);
  // Exactly the minimum counts.
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, minExperience: 3, categories: ["nannies"] })), ["a"]);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, availability: "live-in" })), ["a"]);
  assert.deepEqual(ids(filterAndSortWorkers(workers, { ...DEFAULT_SEARCH, availability: "part-time" })), []);
});

test("countByCategory: facet counts ignore the category filter, list every category", () => {
  const names = { nannies: "Nannies", drivers: "Drivers", chefs: "Chefs" };
  assert.deepEqual(countByCategory(workers, DEFAULT_SEARCH, names), { nannies: 1, drivers: 2, chefs: 0 });
  // Ticking a category does not change the counts.
  assert.deepEqual(countByCategory(workers, { ...DEFAULT_SEARCH, categories: ["nannies"] }, names), {
    nannies: 1,
    drivers: 2,
    chefs: 0,
  });
  // Other filters do.
  assert.deepEqual(countByCategory(workers, { ...DEFAULT_SEARCH, verifiedOnly: true }, names), {
    nannies: 1,
    drivers: 1,
    chefs: 0,
  });
  // Rejected and suspended workers are never counted; unknown categories are ignored.
  const extra = [...workers, worker({ id: "z", categorySlug: "plumbers" })];
  assert.equal(Object.values(countByCategory(extra, DEFAULT_SEARCH, names)).reduce((a, b) => a + b, 0), 3);
});

test("counts add up to the unfiltered-by-category total", () => {
  const names = { nannies: "Nannies", drivers: "Drivers" };
  const p = { ...DEFAULT_SEARCH, minExperience: 5 as const };
  const sum = Object.values(countByCategory(workers, p, names)).reduce((a, b) => a + b, 0);
  assert.equal(sum, filterAndSortWorkers(workers, p, names).length);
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

test("resultRange", () => {
  assert.deepEqual(resultRange({ page: 1, total: 0 }), { from: 0, to: 0 });
  assert.deepEqual(resultRange({ page: 1, total: 5 }), { from: 1, to: 5 });
  assert.deepEqual(resultRange({ page: 2, total: 30 }), { from: 13, to: 24 });
  assert.deepEqual(resultRange({ page: 3, total: 30 }), { from: 25, to: 30 });
});

test("browseHref: omits defaults and resets page when a filter changes", () => {
  assert.equal(browseHref(DEFAULT_SEARCH), "/browse");
  const p = { ...DEFAULT_SEARCH, q: "nanny care", categories: ["nannies"], page: 3 };
  assert.equal(browseHref(p), "/browse?q=nanny+care&category=nannies&page=3");
  assert.equal(browseHref(p, { page: 4 }), "/browse?q=nanny+care&category=nannies&page=4");
  assert.equal(browseHref(p, { categories: [] }), "/browse?q=nanny+care");
  // Changing the view keeps the page.
  assert.equal(browseHref(p, { view: "list" }), "/browse?q=nanny+care&category=nannies&page=3&view=list");
  assert.equal(
    browseHref({ ...DEFAULT_SEARCH, categories: ["nannies", "drivers"], minExperience: 5, availability: "live-in" }),
    "/browse?category=nannies&category=drivers&exp=5&availability=live-in",
  );
  assert.equal(
    browseHref({ ...DEFAULT_SEARCH, verifiedOnly: true, sort: "experience", location: "adama" }),
    "/browse?location=adama&verified=1&sort=experience",
  );
});
