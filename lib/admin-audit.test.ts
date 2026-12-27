import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describeActivity } from "./admin-activity.ts";
import {
  ACTION_TYPES,
  auditArgs,
  auditDetailFromJson,
  auditEventFromRow,
  auditExportCells,
  auditHref,
  auditMatch,
  auditParams,
  eventCode,
  isEventId,
  isFiltered,
  KIND_TYPES,
  overviewFromRow,
  readAuditFilters,
  resultReason,
  type AuditRow,
} from "./admin-audit.ts";
import { ADMIN_TEXT } from "./constants.ts";
import { toCsv } from "./csv.ts";

const TODAY = "2026-12-26";
const all = { permissions: ["workers", "customers", "finance", "roles", "settings"] } as const;

const row: AuditRow = {
  id: 123, occurred_at: "2026-12-26T09:00:00Z", area: "worker", kind: "worker_updated", result: "success",
  actor_id: "user_a", actor_name: "Sara", actor_role: "admin",
  worker_id: "w1", worker_name: "Selam A.", worker_profession: "Chef", worker_photo_key: null,
  profile_id: null, profile_name: null, payment_id: null, amount_santim: null, details: {},
};
const event = (over: Partial<AuditRow>) => auditEventFromRow({ ...row, ...over })!;

test("every kind in the migrations has a label and an action type", () => {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
  const prefix = "worker|category|subcategory|customers?|admin|role|contact|access|payments?|report|refund|settings|maintenance|two_factor|price_rules|job|audit|action|notification|ticket";
  // Names that log_event is given, straight or through a case or a variable.
  const kinds = new Set<string>();
  for (const [call] of sql.matchAll(/log_event\([^;]*;|v_kind :?=[^;]*;|'admin_session_\w+'/g)) {
    for (const [, kind] of call.matchAll(new RegExp(`'((?:${prefix})_[a-z_0-9]+)'`, "g"))) kinds.add(kind);
  }
  for (const other of ["price_santim", "payment_id", "payment_status", ...Object.keys(ACTION_TYPES)]) kinds.delete(other);
  assert.ok(kinds.size > 50, String(kinds.size));
  for (const kind of kinds) {
    assert.ok(ADMIN_TEXT.activity.kinds[kind], `label for ${kind}`);
    assert.ok(kind in KIND_TYPES, `type for ${kind}`);
  }
  assert.deepEqual(Object.keys(KIND_TYPES).sort(), Object.keys(ADMIN_TEXT.activity.kinds).sort());
});

test("filters: the last 30 days by default, and only known values", () => {
  const none = readAuditFilters({}, TODAY);
  assert.deepEqual([none.from, none.to, none.customDates, isFiltered(none)], ["2026-11-27", TODAY, false, false]);
  assert.equal(auditHref("/a", none, 2), "/a?page=2");
  const f = readAuditFilters({ admin: " Sara ", area: "worker", type: "status", result: "failed", from: "2026-02-01", to: "2026-01-01" }, TODAY);
  assert.deepEqual([f.admin, f.from, f.to], ["Sara", "2026-01-01", "2026-02-01"]);
  assert.equal(auditHref("/a", f), "/a?admin=Sara&area=worker&type=status&result=failed&from=2026-01-01&to=2026-02-01");
  assert.deepEqual(readAuditFilters(auditParams(f), TODAY), f);
  const odd = readAuditFilters({ area: "x", type: "constructor", result: "x", from: "x", action: "a".repeat(500) }, TODAY);
  assert.deepEqual([odd.area, odd.type, odd.result, odd.customDates, odd.action.length], [null, null, null, false, 80]);
  assert.equal(readAuditFilters({ to: "2026-06-30" }, TODAY).from, "2026-06-01");
});

test("action words and types become event kinds and refused actions", () => {
  assert.deepEqual(auditMatch({ action: "", type: null }), { kinds: null, actions: null });
  const refund = auditMatch({ action: "REFUND", type: null });
  assert.deepEqual(refund, { kinds: ["refund_recorded"], actions: ["admin_record_refund"] });
  assert.deepEqual(auditMatch({ action: "no such words", type: null }), { kinds: [], actions: [] });
  assert.deepEqual(auditMatch({ action: "refund", type: "export" }), { kinds: [], actions: [] });
  assert.ok(auditMatch({ action: "failed", type: null }).kinds?.includes("action_failed"));
  assert.deepEqual(
    auditMatch({ action: "action failed", type: "money" }),
    { kinds: [], actions: ["admin_record_refund", "admin_resolve_payment_issue", "admin_request_payment_check"] },
  );
  assert.equal(Object.keys(ACTION_TYPES).length, Object.keys(ADMIN_TEXT.activity.actions).length);
  const args = auditArgs(readAuditFilters({ admin: "sara", result: "denied" }, TODAY));
  assert.deepEqual([args.p_admin, args.p_result, args.p_area, args.p_kinds], ["sara", "denied", null, null]);
});

test("old and new values, and a note when a value is not kept", () => {
  const e = event({
    details: {
      changed: ["name", "experience", "status", "price"], old_status: "pending", status: "verified", old_price_santim: 5000, price_santim: 6000,
      changes: { experience: { from: 3, to: 5 }, listing: { from: false, to: true }, availability: { from: null, to: "full-time" } },
    },
  });
  assert.deepEqual(e.changes, [
    { field: "status", from: "Pending", to: "Verified", kept: true },
    { field: "price", from: "ETB 50", to: "ETB 60", kept: true },
    { field: "experience", from: "3", to: "5", kept: true },
    { field: "listing", from: "No", to: "Yes", kept: true },
    { field: "availability", from: null, to: "Full-time", kept: true },
    { field: "name", from: null, to: null, kept: false },
  ]);
  const role = event({ area: "role", kind: "role_changed", worker_id: null, details: { old_role: null, role: "admin" } });
  assert.deepEqual(role.changes, [{ field: "role", from: "Customer", to: "Admin", kept: true }]);
  const rules = event({ area: "settings", kind: "price_rules_changed", details: { old_default: null, default: 5000, old_min: 1000, min: 1000, old_max: 1, max: 2 } });
  assert.deepEqual(rules.changes.map((c) => [c.field, c.from]), [["default price", null], ["max price", "ETB 0.01"]]);
  assert.deepEqual(event({ area: "settings", kind: "maintenance_on" }).changes, [{ field: "maintenance", from: "No", to: "Yes", kept: true }]);
  assert.deepEqual(event({ details: { changes: "x" } }).changes, []);
});

test("refused actions say what was tried and why, and never look like a success", () => {
  const failed = event({ kind: "action_failed", result: "failed", details: { action: "admin_save_worker", code: "DW003" } });
  assert.deepEqual(describeActivity(failed, all), { title: "Action failed", subject: "Save worker – Selam A.", href: "/admin/workers/w1" });
  assert.match(resultReason(failed), /Nothing changed.*phone number.*\(DW003\)/);
  const page = event({ area: "security", kind: "access_denied", result: "denied", worker_id: null, worker_name: null, details: { action: "open_page", code: "finance" } });
  assert.equal(describeActivity(page, all).subject, "Open a page");
  assert.match(resultReason(page), /payments/);
  assert.equal(event({ result: "something new" }).result, "failed");
  const session = event({ area: "security", kind: "admin_session_started", worker_id: null, worker_name: null, profile_id: "user_a", profile_name: "Sara" });
  assert.deepEqual(describeActivity(session, all), { title: "Admin signed in", subject: "Sara", href: "/admin/settings/admins" });
});

test("the address says whether it was verified, and is absent without the permission", () => {
  assert.equal(event({}).request, null);
  assert.deepEqual(event({ ip: "203.0.113.7", ip_verified: true, user_agent: null }).request, { ip: "203.0.113.7", verified: true, userAgent: null });
});

test("details and figures refuse an answer they do not understand", () => {
  assert.equal(auditDetailFromJson(null), null);
  assert.equal(auditDetailFromJson({ event: row, related: [row, { ...row, area: "future" }] })?.related.length, 1);
  assert.equal(overviewFromRow({ total: 1 }), null);
  assert.deepEqual(overviewFromRow({ total: "5", active_admins: 2, succeeded: 3, not_succeeded: 1, security_alerts: null }), {
    total: 5, activeAdmins: 2, succeeded: 3, notSucceeded: 1, securityAlerts: null,
  });
  assert.equal(eventCode(123), "EV-000123");
  assert.deepEqual(["1", "0", "-1", "1e3", "abc", "9".repeat(30)].map(isEventId), [true, false, false, false, false, false]);
});

test("the CSV has a cell for every column, no address, and no formulas", () => {
  const rows = auditExportCells(
    [{ ...row, worker_name: "=cmd()", ip: "203.0.113.7", details: { changed: ["name"], changes: { experience: { from: 1, to: 2 } } } }, { ...row, area: "future" }],
    all,
  )!;
  const columns = ADMIN_TEXT.auditLog.exportCsv.columns;
  for (const r of rows) assert.equal(r.length, columns.length);
  const csv = toCsv(columns, rows);
  assert.ok(csv.includes("'=cmd()"));
  assert.ok(!csv.includes("203.0.113.7"));
  assert.match(csv, /Years of experience: 1 to 2; Name: Changed, value not kept/);
  assert.equal(rows[1][0], "EV-000123");
  assert.equal(auditExportCells({}, all), null);
});
