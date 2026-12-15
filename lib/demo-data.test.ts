import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEMO_SHOWCASE,
  DEMO_TESTIMONIALS,
  DEMO_WORKER_PROFILES,
  DEMO_WORKERS,
  isDemoContentEnabled,
} from "./demo-data.ts";

test("demo content is disabled in production", () => {
  assert.equal(isDemoContentEnabled("production"), false);
  assert.equal(isDemoContentEnabled("development"), true);
  assert.equal(isDemoContentEnabled("test"), true);
});

test("every demo record is marked as demo", () => {
  for (const r of [...DEMO_WORKERS, ...DEMO_TESTIMONIALS]) assert.equal(r.isDemo, true);
});

test("every demo worker has a profile, and profiles are demo too", () => {
  assert.equal(DEMO_WORKER_PROFILES.length, DEMO_WORKERS.length);
  for (const p of DEMO_WORKER_PROFILES) {
    assert.equal(p.isDemo, true);
    assert.ok(p.bio.length > 0);
    assert.ok(p.skills.length > 0);
    assert.ok(p.languages.length > 0);
  }
});

test("demo workers and profiles contain no phone numbers or emails", () => {
  const json = JSON.stringify([DEMO_WORKERS, DEMO_WORKER_PROFILES]);
  assert.doesNotMatch(json, /@/);
  assert.doesNotMatch(json, /phone/i);
  // Ethiopian numbers: +251..., 09..., 07... with 8 more digits.
  assert.doesNotMatch(json, /(\+?251|0[79])[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{3}/);
});

test("design system showcase content is demo and has no phone numbers", () => {
  assert.equal(DEMO_SHOWCASE.isDemo, true);
  assert.equal(DEMO_SHOWCASE.worker.isDemo, true);
  const text = JSON.stringify(DEMO_SHOWCASE);
  assert.doesNotMatch(text, /\+?251|\b0?9\d{8}\b|\d{3}[ -]?\d{3}[ -]?\d{3,4}/);
});

test("demo worker cards carry the same availability as their profiles", () => {
  for (const w of DEMO_WORKERS) {
    const profile = DEMO_WORKER_PROFILES.find((p) => p.id === w.id);
    assert.equal(w.availability, profile?.availability, w.id);
  }
});
