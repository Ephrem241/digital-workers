import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_TESTIMONIALS, DEMO_WORKERS, isDemoContentEnabled } from "./demo-data.ts";

test("demo content is disabled in production", () => {
  assert.equal(isDemoContentEnabled("production"), false);
  assert.equal(isDemoContentEnabled("development"), true);
  assert.equal(isDemoContentEnabled("test"), true);
});

test("every demo record is marked as demo", () => {
  for (const r of [...DEMO_WORKERS, ...DEMO_TESTIMONIALS]) assert.equal(r.isDemo, true);
});

test("demo workers contain no phone numbers", () => {
  const json = JSON.stringify(DEMO_WORKERS);
  assert.doesNotMatch(json, /phone/i);
  // Ethiopian numbers: +251..., 09..., 07... with 8 more digits.
  assert.doesNotMatch(json, /(\+?251|0[79])[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{3}/);
});
