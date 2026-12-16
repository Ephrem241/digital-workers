import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkerSummary } from "../types/index.ts";
import {
  firstName,
  firstParagraph,
  initials,
  paragraphs,
  pickSimilarWorkers,
  shareLinks,
  shareableUrl,
} from "./worker-profile.ts";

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

test("bio: first paragraph and paragraphs", () => {
  assert.equal(firstParagraph("  One line.\n\nSecond part."), "One line.");
  assert.equal(firstParagraph("Single\nline break stays."), "Single\nline break stays.");
  assert.equal(firstParagraph(""), "");
  assert.deepEqual(paragraphs("A\n\n\nB\n  \nC"), ["A", "B", "C"]);
  assert.deepEqual(paragraphs("   "), []);
});

test("share: links carry only the encoded url and text", () => {
  const { whatsapp, telegram } = shareLinks("https://x.et/workers/a b", "Selam A. & co");
  assert.equal(whatsapp, "https://wa.me/?text=Selam%20A.%20%26%20co%20https%3A%2F%2Fx.et%2Fworkers%2Fa%20b");
  assert.equal(
    telegram,
    "https://t.me/share/url?url=https%3A%2F%2Fx.et%2Fworkers%2Fa%20b&text=Selam%20A.%20%26%20co",
  );
});

test("share: the shared address drops the hash and query", () => {
  assert.equal(shareableUrl("https://x.et/workers/123?from=browse#contact"), "https://x.et/workers/123");
});
