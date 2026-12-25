import { test } from "node:test";
import assert from "node:assert/strict";
import { accessFromRow } from "./admin-access.ts";
import {
  adminPersonFromRow,
  firstTabHref,
  formatBytes,
  healthSummary,
  isUserId,
  limitsFromDetail,
  moveId,
  priceChangeFromRow,
  readGeneralForm,
  readPriceRules,
  readVersion,
  serverCheckFromJson,
  systemHealth,
  systemStatusFromJson,
  visibleAlertGroups,
  visibleTabs,
} from "./admin-settings.ts";

const SUPER = { permissions: ["workers", "customers", "finance", "roles", "settings"] } as const;
const ADMIN = { permissions: ["workers", "customers"] } as const;
const FINANCE = { permissions: ["finance"] } as const;
const form = (values: Record<string, string>) => new Map(Object.entries(values));

test("tabs: each role sees only its own", () => {
  assert.equal(visibleTabs(SUPER).length, 8);
  assert.deepEqual(visibleTabs(ADMIN), ["categories", "notifications"]);
  assert.deepEqual(visibleTabs(FINANCE), ["payments", "notifications"]);
  assert.equal(firstTabHref(SUPER), "/admin/settings/general");
  assert.equal(firstTabHref(FINANCE), "/admin/settings/payments");
});

test("alert groups follow the role", () => {
  assert.deepEqual(visibleAlertGroups(SUPER), ["purchases", "payments", "verification", "system"]);
  assert.deepEqual(visibleAlertGroups(ADMIN), ["purchases", "verification"]);
  assert.deepEqual(visibleAlertGroups(FINANCE), ["purchases", "payments"]);
});

test("a blocked admin has no permission, whatever the row says", () => {
  const row = { role: "super_admin", full_name: "A", permissions: ["settings"] };
  assert.deepEqual(accessFromRow({ ...row, blocked: null })?.permissions, ["settings"]);
  assert.deepEqual(accessFromRow({ ...row, blocked: "needs_two_factor" })?.permissions, []);
  const other = accessFromRow({ ...row, blocked: "something new" });
  assert.equal(other?.blocked, "turned_off");
  assert.deepEqual(other?.permissions, []);
});

test("general form: cleans, checks and allows empty contacts", () => {
  const ok = readGeneralForm(form({ name: "  Digital   Workers ", description: "Find help", supportEmail: "", supportPhone: "" }));
  assert.deepEqual(ok.value, { name: "Digital Workers", description: "Find help", supportEmail: "", supportPhone: "" });
  const contacts = readGeneralForm(form({ name: "A", description: "B", supportEmail: " Help@Example.COM ", supportPhone: "0911 234 567" }));
  assert.equal(contacts.value?.supportEmail, "help@example.com");
  assert.equal(contacts.value?.supportPhone, "+251911234567");
  const bad = readGeneralForm(form({ name: "", description: "x".repeat(201), supportEmail: "nope", supportPhone: "12" }));
  assert.equal(bad.value, null);
  assert.deepEqual(bad.errors, {
    name: "required",
    description: "tooLong",
    supportEmail: "invalidEmail",
    supportPhone: "invalidPhone",
  });
});

test("readVersion accepts only a whole number", () => {
  assert.equal(readVersion("12"), 12);
  for (const v of ["", "-1", "1.5", "abc", null, 3]) assert.equal(readVersion(v), null);
});

test("price rules: optional default, order and range", () => {
  assert.deepEqual(readPriceRules(form({ default: "", min: "20", max: "500" })).value, {
    defaultSantim: null,
    minSantim: 2000,
    maxSantim: 50_000,
  });
  assert.deepEqual(readPriceRules(form({ default: "50", min: "500", max: "20" })).errors, { min: "minAboveMax" });
  assert.deepEqual(readPriceRules(form({ default: "10", min: "20", max: "500" })).errors, { default: "defaultOutside" });
  assert.deepEqual(readPriceRules(form({ default: "", min: "", max: "x" })).errors, { min: "required", max: "invalidNumber" });
  assert.deepEqual(readPriceRules(form({ default: "", min: "0", max: "500" })).errors, { min: "priceRange" });
});

test("limitsFromDetail reads only two whole numbers", () => {
  assert.deepEqual(limitsFromDetail("2000,50000"), { min: 2000, max: 50_000 });
  for (const v of [null, undefined, "", "2000", "a,b", "1,2,3"]) assert.equal(limitsFromDetail(v), null);
});

test("price history: a worker's price, and only the rules that changed", () => {
  const base = { id: "7", occurred_at: "2026-12-25T00:00:00Z", actor_id: "user_1", actor_name: null, total_count: 1 };
  const worker = priceChangeFromRow({
    ...base, kind: "worker_price_changed", worker_id: "w", worker_name: "Selam",
    details: { old_price_santim: 5000, price_santim: 6000 },
  });
  assert.deepEqual(worker.parts, [{ field: "price", from: 5000, to: 6000 }]);
  assert.equal(worker.actor, "");
  const rules = priceChangeFromRow({
    ...base, actor_id: null, kind: "price_rules_changed", worker_id: null, worker_name: null,
    details: { old_default: null, default: 5000, old_min: 100, min: 100, old_max: 900, max: 800 },
  });
  assert.deepEqual(rules.parts, [{ field: "default", from: null, to: 5000 }, { field: "max", from: 900, to: 800 }]);
  assert.equal(rules.actor, null);
});

test("admins: an unknown role is dropped and ids are checked", () => {
  const row = { id: "user_1", full_name: " A ", email: null, role: "admin", is_active: true, turned_off_at: null, created_at: "", is_me: false };
  assert.equal(adminPersonFromRow(row)?.name, "A");
  assert.equal(adminPersonFromRow({ ...row, role: "customer" }), null);
  assert.equal(isUserId("user_2abC9"), true);
  for (const v of ["", "user_", "user_a/b", "sess_1", null, `user_${"a".repeat(61)}`]) assert.equal(isUserId(v), false);
});

test("moveId swaps neighbours and stops at the ends", () => {
  assert.deepEqual(moveId(["a", "b", "c"], "b", -1), ["b", "a", "c"]);
  assert.deepEqual(moveId(["a", "b", "c"], "c", 1), ["a", "b", "c"]);
  assert.deepEqual(moveId(["a", "b"], "x", 1), ["a", "b"]);
});

const provider = { code: "p", integrated: true, webhookUrl: "https://x/p", secrets: [{ name: "KEY", set: true }] };
const storage = { publicBucket: true, privateBucket: true, mediaUrl: true, purge: false };

test("server check: keeps names and yes or no, never a value", () => {
  const check = serverCheckFromJson({
    providers: [{ ...provider, secrets: [{ name: "KEY", set: "sk_live_123", value: "sk_live_123" }] }],
    storage: null,
  });
  assert.equal(JSON.stringify(check).includes("sk_live"), false);
  assert.deepEqual(check?.providers[0].secrets, [{ name: "KEY", set: false }]);
  assert.equal(serverCheckFromJson({ error: "server" }), null);
  assert.equal(serverCheckFromJson(null), null);
});

const status = (jobs: object, schedules: unknown) =>
  systemStatusFromJson({
    checked_at: "2026-12-25T10:00:00Z",
    database: { size_bytes: 1, version: "17" },
    jobs: { pending: 0, running: 0, failed: 0, oldest_due_at: null, ...jobs },
    schedules,
  });
const running = [{ name: "outbox", active: true, last_run_at: "2026-12-25T09:59:00Z", last_status: "succeeded" }];

test("health: working only when every check passed", () => {
  const server = serverCheckFromJson({ providers: [], storage });
  const ok = systemHealth(status({}, running), server);
  assert.deepEqual(healthSummary(ok), { state: "ok", count: 0 });
  // A check that failed is unknown, never working.
  assert.deepEqual(systemHealth(null, null), { database: "unknown", jobs: "unknown", functions: "unknown", storage: "unknown" });
  assert.equal(healthSummary(systemHealth(status({}, running), null)).state, "unknown");
  // No schedule at all: we cannot say that jobs run.
  assert.equal(systemHealth(status({}, null), server).jobs, "unknown");
  assert.equal(systemHealth(status({}, []), server).jobs, "unknown");
  // Problems.
  assert.equal(systemHealth(status({ failed: 1 }, running), server).jobs, "problem");
  assert.equal(systemHealth(status({ oldest_due_at: "2026-12-25T09:40:00Z" }, running), server).jobs, "problem");
  assert.equal(systemHealth(status({}, [{ ...running[0], active: false }]), server).jobs, "problem");
  const broken = systemHealth(status({ failed: 1 }, running), serverCheckFromJson({ providers: [], storage: { ...storage, privateBucket: false } }));
  assert.deepEqual(healthSummary(broken), { state: "problem", count: 2 });
  assert.equal(systemStatusFromJson({}), null);
});

test("formatBytes", () => {
  assert.equal(formatBytes(53_477_376), "51 MB");
  assert.equal(formatBytes(10), "1 MB");
  assert.equal(formatBytes(3 * 1024 ** 3), "3.0 GB");
});
