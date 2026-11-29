import { test } from "node:test";
import assert from "node:assert/strict";
import { formatEtb } from "./pricing.ts";

test("formats whole birr without decimals", () => {
  assert.equal(formatEtb(5000), "ETB 50");
  assert.equal(formatEtb(0), "ETB 0");
});

test("formats santim with two decimals", () => {
  assert.equal(formatEtb(5025), "ETB 50.25");
  assert.equal(formatEtb(5005), "ETB 50.05");
});

test("groups thousands", () => {
  assert.equal(formatEtb(61875000), "ETB 618,750");
});

test("rejects fractional, negative and unsafe amounts", () => {
  assert.throws(() => formatEtb(50.5), RangeError);
  assert.throws(() => formatEtb(-1), RangeError);
  assert.throws(() => formatEtb(Number.NaN), RangeError);
});
