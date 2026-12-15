import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkerSummary } from "../types/index.ts";
import { firstName, initials, pickSimilarWorkers } from "./worker-profile.ts";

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

const me = worker({ id: "me" });
const all = [
  worker({ id: "drv-addis", categorySlug: "drivers" }),
  me,
  worker({ id: "nanny-adama", locationSlug: "adama" }),
  worker({ id: "chef-adama", categorySlug: "chefs", locationSlug: "adama" }),
  worker({ id: "nanny-addis" }),
];

test("similar: same category first, then same location, never self", () => {
  assert.deepEqual(
    pickSimilarWorkers(me, all, 10).map((w) => w.id),
    ["nanny-adama", "nanny-addis", "drv-addis"],
  );
});

test("similar: respects the limit", () => {
  assert.deepEqual(pickSimilarWorkers(me, all, 1).map((w) => w.id), ["nanny-adama"]);
  assert.deepEqual(pickSimilarWorkers(me, all, 0), []);
});

test("similar: nothing related gives an empty list", () => {
  assert.deepEqual(pickSimilarWorkers(me, [me, all[3]]), []);
});

test("names: first name and initials", () => {
  assert.equal(firstName("Mekdes T."), "Mekdes");
  assert.equal(firstName("  Abebe  "), "Abebe");
  assert.equal(initials("Mekdes T."), "MT");
  assert.equal(initials("abebe kebede tesfaye"), "AK");
  assert.equal(initials("  Ruth "), "R");
});
