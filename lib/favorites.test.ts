import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareIdsFromParam,
  favoritesHref,
  inPickedOrder,
  parseFavoritesParams,
  toggleCompare,
  type FavoritesParams,
} from "./favorites.ts";

const A = "3f2b8c1e-9a4d-4c7e-8b1a-2d3e4f5a6b7c";
const B = "6a1e2f3c-1111-4c7e-8b1a-2d3e4f5a6b7c";
const C = "7b1e2f3c-2222-4c7e-8b1a-2d3e4f5a6b7c";
const D = "8c1e2f3c-3333-4c7e-8b1a-2d3e4f5a6b7c";
const PATH = "/account/favorites";
const DEFAULTS: FavoritesParams = { q: "", sort: "recent", page: 1, compare: [], show: false };

test("parseFavoritesParams: defaults for missing and bad values", () => {
  assert.deepEqual(parseFavoritesParams({}), DEFAULTS);
  assert.deepEqual(
    parseFavoritesParams({ q: "   ", sort: "rating", page: "-2", compare: "x,<script>", show: "yes" }),
    DEFAULTS,
  );
});

test("parseFavoritesParams: reads every value, first of repeated ones", () => {
  assert.deepEqual(
    parseFavoritesParams({ q: "  hana   t ", sort: ["name", "recent"], page: "2", compare: `${A},${B}`, show: "1" }),
    { q: "hana t", sort: "name", page: 2, compare: [A, B], show: true },
  );
  assert.equal(parseFavoritesParams({ q: "a".repeat(500) }).q.length, 100);
});

test("compareIdsFromParam: no duplicates, at most three", () => {
  assert.deepEqual(compareIdsFromParam(`${A},${A.toUpperCase()},${B}`), [A, B]);
  assert.deepEqual(compareIdsFromParam([A, B, C, D].join(",")), [A, B, C]);
});

test("favoritesHref: leaves out defaults and round-trips", () => {
  assert.equal(favoritesHref(PATH, DEFAULTS), PATH);
  const params: FavoritesParams = { q: "chef & co", sort: "price-low", page: 3, compare: [A, B], show: true };
  const href = favoritesHref(PATH, params);
  const query = Object.fromEntries(new URL(href, "https://x.test").searchParams);
  assert.deepEqual(parseFavoritesParams(query), params);
});

test("favoritesHref: the table closes below two workers", () => {
  assert.equal(favoritesHref(PATH, { ...DEFAULTS, compare: [A], show: true }), `${PATH}?compare=${A}`);
});

test("toggleCompare: adds, removes, and ignores a fourth", () => {
  assert.deepEqual(toggleCompare([A], B), [A, B]);
  assert.deepEqual(toggleCompare([A, B], A), [B]);
  assert.deepEqual(toggleCompare([A, B, C], D), [A, B, C]);
  assert.deepEqual(toggleCompare([A, B, C], C), [A, B]);
});

test("inPickedOrder: keeps the picked order and skips missing workers", () => {
  const w = (workerId: string) => ({ workerId });
  assert.deepEqual(inPickedOrder([C, A, B], [w(A), w(C)]), [w(C), w(A)]);
});
