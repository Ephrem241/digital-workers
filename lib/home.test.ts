import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME_TEXT } from "./constants.ts";
import { heroTrustItems, starRating } from "./home.ts";

test("hero trust items show the real verified count when there is one", () => {
  const items = heroTrustItems(12);
  assert.equal(items.length, 3);
  assert.equal(items[0], "12 Verified Professionals");
  assert.deepEqual(items.slice(1), HOME_TEXT.hero.trust.slice(1));
});

test("hero trust items use the singular for one worker", () => {
  assert.equal(heroTrustItems(1)[0], "1 Verified Professional");
});

test("hero trust items never show zero, negative or unknown counts", () => {
  for (const n of [null, 0, -3, 2.5, Number.NaN]) {
    assert.deepEqual(heroTrustItems(n), HOME_TEXT.hero.trust);
  }
});

test("star ratings accept whole numbers from 1 to 5 only", () => {
  assert.equal(starRating(5), 5);
  assert.equal(starRating(1), 1);
  for (const n of [null, 0, 6, 4.5, Number.NaN]) assert.equal(starRating(n), null);
});
