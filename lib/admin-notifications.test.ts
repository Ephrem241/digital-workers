import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import {
  describeNotification,
  detailAction,
  healthPercent,
  isNarrowed,
  isPreferences,
  kindsMatching,
  notificationArgs,
  notificationDetailFromJson,
  notificationFromRow,
  notificationOverviewFromJson,
  notificationsHref,
  NOTIFICATION_RULES,
  openIdFromParam,
  readNotificationFilters,
  visibleCategories,
  type NotificationRow,
} from "./admin-notifications.ts";
import { ADMIN_TEXT } from "./constants.ts";

const SUPER = { permissions: ["workers", "customers", "finance", "roles", "settings"] } as const;
const FINANCE = { permissions: ["finance"] } as const;
const ADMIN = { permissions: ["workers", "customers"] } as const;

const row: NotificationRow = {
  notification_id: "7", category: "workers", priority: "high", read_at: null, archived_at: null, payment_reference: null,
  id: 123, occurred_at: "2026-12-26T09:00:00Z", area: "worker", kind: "worker_created",
  actor_id: "user_a", actor_name: "Sara", actor_role: "admin",
  worker_id: "w1", worker_name: "Selam A.", worker_profession: "Chef", worker_photo_key: null,
  profile_id: null, profile_name: null, payment_id: null, amount_santim: null, details: {},
} as NotificationRow;
const make = (over: Partial<NotificationRow>) => notificationFromRow({ ...row, ...over })!;

test("the rules here are the rules in the database, and every kind has words", () => {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
  // The latest version wins.
  const body = [...sql.matchAll(/function private\.notification_rule\([\s\S]*?\$\$([\s\S]*?)\$\$/g)].at(-1)?.[1] ?? "";
  const inSql = new Set([...body.matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]));
  for (const [kind, [category, priority]] of Object.entries(NOTIFICATION_RULES)) {
    assert.ok(inSql.has(kind), `${kind} is in the database`);
    assert.ok(inSql.has(category) && inSql.has(priority), kind);
    assert.ok(ADMIN_TEXT.notifications.titles[kind], `title of ${kind}`);
    assert.ok(ADMIN_TEXT.notifications.texts[kind], `text of ${kind}`);
    assert.ok(ADMIN_TEXT.notifications.details[kind], `details of ${kind}`);
    assert.ok(ADMIN_TEXT.activity.kinds[kind], `event label of ${kind}`);
  }
  for (const words of ["titles", "texts", "details"] as const) {
    assert.equal(Object.keys(ADMIN_TEXT.notifications[words]).length, Object.keys(NOTIFICATION_RULES).length);
  }
});

test("each role sees only its own categories", () => {
  assert.deepEqual(visibleCategories(SUPER), ["system", "payments", "workers", "customers", "support", "security"]);
  assert.deepEqual(visibleCategories(FINANCE), ["payments", "support"]);
  assert.deepEqual(visibleCategories(ADMIN), ["workers", "customers", "support"]);
});

test("filters: only known values, and the address keeps them", () => {
  const none = readNotificationFilters({});
  assert.equal(isNarrowed(none), false);
  assert.equal(notificationsHref("/n", none), "/n");
  const f = readNotificationFilters({ category: "payments", q: " failed ", period: "7d", priority: "high", state: "unread", sort: "oldest" });
  assert.equal(notificationsHref("/n", f, { page: 2, open: 9 }), "/n?category=payments&q=failed&period=7d&priority=high&state=unread&sort=oldest&page=2&open=9");
  assert.equal(isNarrowed(f), true);
  assert.deepEqual(readNotificationFilters({ category: "constructor", period: "x", priority: "x", state: "x", sort: "x" }), none);
  assert.equal(readNotificationFilters({ q: "a".repeat(500) }).q.length, 80);
  assert.deepEqual([openIdFromParam("12"), openIdFromParam("0"), openIdFromParam("1e3"), openIdFromParam("-1"), openIdFromParam(undefined)], [12, null, null, null, null]);
});

test("arguments: Ethiopian days, and words become kinds", () => {
  const args = (raw: Record<string, string>) => notificationArgs(readNotificationFilters(raw), "2026-12-27");
  assert.deepEqual([args({}).p_from, args({}).p_kinds, args({}).p_search], [null, null, null]);
  assert.equal(args({ period: "today" }).p_from, "2026-12-27");
  assert.equal(args({ period: "7d" }).p_from, "2026-12-21");
  assert.equal(args({ period: "30d" }).p_from, "2026-11-28");
  assert.deepEqual(kindsMatching("failed PAYMENT"), ["payment_failed"]);
  assert.deepEqual(args({ q: "nobody" }).p_kinds, []);
});

test("rows: an unknown kind, category or priority is skipped", () => {
  assert.equal(make({}).id, 7);
  assert.equal(make({ read_at: "2026-12-26T10:00:00Z" }).read, true);
  assert.equal(notificationFromRow({ ...row, category: "other" }), null);
  assert.equal(notificationFromRow({ ...row, priority: "urgent" }), null);
  assert.equal(notificationFromRow({ ...row, kind: "worker_updated" }), null);
});

test("words: names and amounts, never a note, and test payments say so", () => {
  assert.deepEqual(describeNotification(make({}), SUPER), {
    title: "New Worker Awaiting Verification",
    text: "Selam A. needs review.",
    detail: "A new worker profile was added for Selam A. (Chef). Please review and verify the information before publishing.",
    action: { label: "Review Worker", href: "/admin/workers/w1#review" },
  });
  const failed = make({ category: "payments", area: "finance", kind: "payment_failed", payment_id: "p1", amount_santim: 5000, payment_reference: "DW-1", details: { mode: "test", reason: "secret note" } });
  const words = describeNotification(failed, SUPER);
  assert.match(words.text, /^Payment failed for reference DW-1\./);
  assert.ok(!JSON.stringify(words).includes("secret note"));
  assert.equal(words.action?.href, "/admin/payments/p1");
  assert.match(describeNotification(make({ worker_id: null, worker_name: null }), SUPER).text, new RegExp(ADMIN_TEXT.activity.deletedWorker));
  for (const [kind, [category, priority]] of Object.entries(NOTIFICATION_RULES)) {
    const w = describeNotification(make({ kind, category, priority }), SUPER);
    assert.ok(w.title && w.text && w.detail && !/undefined|null/.test(w.text + w.detail), kind);
  }
});

test("links: only for a role that may open them, and never to a deleted record", () => {
  assert.equal(describeNotification(make({}), FINANCE).action, null);
  assert.equal(describeNotification(make({ worker_id: null }), SUPER).action, null);
  const security = make({ category: "security", priority: "critical", area: "security", kind: "access_denied" });
  assert.equal(describeNotification(security, SUPER).action?.href, "/admin/audit-log/123");
  const job = make({ category: "system", area: "system", kind: "job_failed" });
  assert.equal(describeNotification(job, SUPER).action?.href, "/admin/settings/system");
  const ticket = make({ category: "support", area: "support", kind: "ticket_created", worker_id: null, worker_name: null, profile_id: "user_c", profile_name: "Hana", details: { ticket: 142, category: "refund", subject: "secret text" } });
  assert.equal(describeNotification(ticket, SUPER).text, "Hana opened #TK-00142 (Refund Requests).");
  assert.ok(!JSON.stringify(describeNotification(ticket, SUPER)).includes("secret text"));
  assert.equal(describeNotification(ticket, FINANCE).action?.href, "/admin/support?ticket=142");
  assert.equal(describeNotification(ticket, { permissions: ["workers"] }).action, null);
});

test("details: a worker who was already reviewed is viewed, not reviewed", () => {
  const json = (status: string) => ({ notification: row, worker: { status, location: "Adama", area: null, created_at: "2026-12-26T09:00:00Z", photo_id: null }, payment: null, person: null });
  assert.equal(detailAction(notificationDetailFromJson(json("pending"))!, SUPER)?.label, "Review Worker");
  assert.equal(detailAction(notificationDetailFromJson(json("verified"))!, SUPER)?.label, "View Worker");
  assert.equal(notificationDetailFromJson(null), null);
  assert.equal(notificationDetailFromJson({ notification: { ...row, kind: "x" } }), null);
});

test("figures: refuse an answer they do not understand, and never round up to 100%", () => {
  const health = { passed: 3, run: 4, skipped: 0, failed: ["failed_jobs"] };
  const o = notificationOverviewFromJson({ unread: 2, total: 5, today: 1, newest_id: 9, categories: { workers: 3, other: 1 }, health })!;
  assert.deepEqual([o.newestId, o.categories, healthPercent(o.health)], [9, { workers: 3 }, 75]);
  assert.equal(healthPercent({ passed: 299, run: 300, skipped: 0, failed: null }), 99);
  assert.equal(healthPercent({ passed: 0, run: 0, skipped: 4, failed: null }), 0);
  assert.equal(notificationOverviewFromJson({ unread: 2 }), null);
  assert.equal(notificationOverviewFromJson({ unread: 0, total: 0, today: 0, newest_id: null, categories: {}, health: { ...health, failed: null } })?.newestId, null);
});

test("preferences: five yes or no answers, and nothing about security is read", () => {
  assert.equal(isPreferences({ system: true, payments: false, workers: true, customers: true, support: true }), true);
  assert.equal(isPreferences({ system: true, payments: "no", workers: true, customers: true, support: true }), false);
  assert.equal(isPreferences(null), false);
});
