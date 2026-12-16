import { test } from "node:test";
import assert from "node:assert/strict";
import { AUTH_TEXT, HOME_TEXT } from "./constants.ts";
import { APP_SHELL_MIN_STALE, authTrustItems, HOME_WORKERS_CACHE_LIFE, heroTrustItems, starRating } from "./home.ts";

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

test("short hero trust items say the same things in fewer words", () => {
  assert.deepEqual(heroTrustItems(12, { short: true }), [
    "12 Verified Workers",
    ...HOME_TEXT.hero.trustShort.slice(1),
  ]);
  assert.equal(heroTrustItems(1, { short: true })[0], "1 Verified Worker");
  assert.equal(heroTrustItems(12, { short: true }).length, heroTrustItems(12).length);
  for (const n of [null, 0, -3, 2.5]) {
    assert.deepEqual(heroTrustItems(n, { short: true }), HOME_TEXT.hero.trustShort);
  }
});

test("star ratings accept whole numbers from 1 to 5 only", () => {
  assert.equal(starRating(5), 5);
  assert.equal(starRating(1), 1);
  for (const n of [null, 0, 6, 4.5, Number.NaN]) assert.equal(starRating(n), null);
});

test("landing page worker reads stay in the App Shell (no URL data error on /)", () => {
  // Next.js leaves "use cache" entries with stale under 5 minutes out of the
  // shell; awaited outside Suspense on / they then raise instant-shell-url-data.
  assert.ok(HOME_WORKERS_CACHE_LIFE.stale >= APP_SHELL_MIN_STALE);
  // The server still refreshes the data every minute.
  assert.equal(HOME_WORKERS_CACHE_LIFE.revalidate, 60);
  assert.ok(HOME_WORKERS_CACHE_LIFE.expire >= HOME_WORKERS_CACHE_LIFE.revalidate);
});

test("auth trust strip shows the real verified count first", () => {
  assert.deepEqual(authTrustItems(12), ["12 Verified Professionals", ...HOME_TEXT.hero.trust]);
});

test("auth trust strip never shows a zero or unknown count", () => {
  for (const n of [null, 0, -1]) {
    const items = authTrustItems(n);
    assert.equal(items.length, 4);
    assert.equal(items[0], AUTH_TEXT.trustFallbackFirst);
    assert.ok(items.every((item) => !/\d/.test(item)));
  }
});
