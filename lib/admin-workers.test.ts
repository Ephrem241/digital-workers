import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formSnapshot,
  isFormChanged,
  publishState,
  actionResult,
  allowedDecisions,
  availableActions,
  hasWorkerFilters,
  missingToPublish,
  nextStep,
  publishItemsFromDetail,
  readWorkerFilters,
  validateReview,
  workerCode,
  workerCountsFromRow,
  workerHistoryFromRow,
  workersHref,
} from "./admin-workers.ts";

const DEFAULTS = readWorkerFilters({});

test("readWorkerFilters: defaults and unknown values", () => {
  assert.deepEqual(DEFAULTS, {
    search: "",
    categorySlug: null,
    locationSlug: null,
    status: null,
    sort: "recent",
    view: "list",
    page: 1,
  });
  assert.deepEqual(
    readWorkerFilters({ category: "../x", location: "A B", status: "hidden", sort: "drop", view: "map", page: "-3" }),
    DEFAULTS,
  );
  assert.equal(readWorkerFilters({ page: "1e9" }).page, 1);
});

test("readWorkerFilters and workersHref round-trip", () => {
  const href = workersHref("/admin/workers", {
    search: "selam a",
    categorySlug: "nannies",
    locationSlug: "addis-ababa",
    status: "draft",
    sort: "price-low",
    view: "grid",
    page: 3,
  });
  const back = readWorkerFilters(Object.fromEntries(new URL(href, "https://x.test").searchParams));
  assert.equal(workersHref("/admin/workers", back), href);
  assert.equal(workersHref("/admin/workers", DEFAULTS), "/admin/workers");
});

test("workersHref: filters go back to page 1, page and view do not", () => {
  const base = { ...DEFAULTS, page: 4 };
  assert.equal(workersHref("/w", base, { status: "pending" }), "/w?status=pending");
  assert.equal(workersHref("/w", base, { sort: "name" }), "/w?sort=name");
  assert.equal(workersHref("/w", base, { view: "grid" }), "/w?view=grid&page=4");
  assert.equal(workersHref("/w", base, { page: 5 }), "/w?page=5");
});

test("hasWorkerFilters ignores sort, view and page", () => {
  assert.equal(hasWorkerFilters({ ...DEFAULTS, sort: "name", view: "grid", page: 2 }), false);
  assert.equal(hasWorkerFilters({ ...DEFAULTS, locationSlug: "adama" }), true);
});

test("row mappers", () => {
  assert.deepEqual(
    workerCountsFromRow({ total: "8", verified: 6, pending: "2", rejected: null, suspended: undefined, drafts: -1 }),
    { total: 8, verified: 6, pending: 2, rejected: 0, suspended: 0, drafts: 0 },
  );
  const entry = workerHistoryFromRow({
    id: "7",
    old_status: "pending",
    new_status: "verified",
    checks: ["phone_confirmed", "id_seen", "unknown"],
    note: "",
    actor_name: null,
    created_at: "2026-12-19T08:00:00Z",
  });
  assert.deepEqual(entry.checks, ["id_seen", "phone_confirmed"]);
  assert.equal(entry.note, null);
  assert.equal(entry.id, 7);
  assert.equal(workerCode(123), "DW00123");
  assert.equal(workerCode(1234567), "DW1234567");
});

test("allowedDecisions: never the same status, none while suspended", () => {
  assert.deepEqual(allowedDecisions("pending"), ["verified", "rejected"]);
  assert.deepEqual(allowedDecisions("verified"), ["pending", "rejected"]);
  assert.deepEqual(allowedDecisions("suspended"), []);
});

test("validateReview: what each decision needs", () => {
  const checks = ["id_seen", "phone_confirmed"];
  assert.equal(validateReview({ decision: "verified", checks: ["id_seen"], note: "" }).errors.checks, "checksRequired");
  assert.equal(validateReview({ decision: "verified", checks: "id_seen", note: "" }).errors.checks, "checksRequired");
  assert.ok(validateReview({ decision: "verified", checks, note: "" }).input);
  assert.equal(validateReview({ decision: "rejected", checks: [], note: "  " }).errors.note, "noteRequired");
  // A rejection never records ticks left over from a verification.
  assert.deepEqual(validateReview({ decision: "rejected", checks, note: "No ID" }).input?.checks, []);
  assert.equal(validateReview({ decision: "pending", checks: [], note: "x".repeat(501) }).errors.note, "tooLong");
  assert.equal(validateReview({ decision: "suspended", checks, note: "x" }).errors.decision, "invalidChoice");
});

test("missingToPublish and the database's list", () => {
  assert.deepEqual(missingToPublish({ phone: null, bio: " ", skills: [], languages: ["Amharic"], consent: false }), [
    "phone",
    "bio",
    "skills",
    "consent",
  ]);
  assert.deepEqual(publishItemsFromDetail("phone,bio, other"), ["phone", "bio"]);
  assert.deepEqual(publishItemsFromDetail(null), []);
});

test("row actions follow the status", () => {
  assert.equal(nextStep({ verificationStatus: "pending" }), "verify");
  assert.equal(nextStep({ verificationStatus: "suspended" }), "restore");
  assert.equal(nextStep({ verificationStatus: "rejected" }), "edit");
  assert.deepEqual(availableActions({ verificationStatus: "suspended", isListed: true }), ["unpublish", "set_price", "restore"]);
  assert.deepEqual(availableActions({ verificationStatus: "verified", isListed: false }), ["publish", "set_price", "suspend"]);
});

test("actionResult splits successes and failures", () => {
  assert.deepEqual(
    actionResult([
      { id: "a", ok: true, code: null, detail: null },
      { id: "b", ok: false, code: "DW010", detail: "phone,consent" },
      { id: "c", ok: false, code: "DW009", detail: null },
    ]),
    {
      done: 1,
      failures: [
        { id: "b", code: "DW010", missing: ["phone", "consent"] },
        { id: "c", code: "DW009", missing: [] },
      ],
    },
  );
});

test("publishState: draft, unpublished, published", () => {
  assert.equal(publishState({ isListed: false, firstPublishedAt: null }), "draft");
  assert.equal(publishState({ isListed: false, firstPublishedAt: "2026-12-01T00:00:00Z" }), "unpublished");
  assert.equal(publishState({ isListed: true, firstPublishedAt: "2026-12-01T00:00:00Z" }), "published");
  assert.equal(publishState({ isListed: true, firstPublishedAt: null }), "published");
});

test("formSnapshot and isFormChanged", () => {
  const file = { name: "photo.webp" };
  const start = formSnapshot([["displayName", "Abebe"], ["photos", file], ["skills", "Cooking"]]);
  assert.equal(start, formSnapshot([["displayName", "Abebe"], ["skills", "Cooking"]]));
  assert.equal(isFormChanged(start, start), false);
  assert.equal(isFormChanged(start, start, 1), true);
  assert.equal(isFormChanged(start, formSnapshot([["displayName", "Abebe K."], ["skills", "Cooking"]])), true);
  // A field that appears (a ticked box) is a change.
  assert.equal(isFormChanged(start, formSnapshot([["displayName", "Abebe"], ["skills", "Cooking"], ["consent", "on"]])), true);
});
