import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { AUDIT_ACTIONS, auditedAction, failureArgs, failureFrom, type AuditAction } from "./audit-actions.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const migrations = readdirSync(new URL("../supabase/migrations/", import.meta.url))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => read(`../supabase/migrations/${f}`))
  .join("\n");
const names = Object.keys(AUDIT_ACTIONS) as AuditAction[];

test("the actions and their areas are the ones in the database", () => {
  // The latest version wins.
  const body = [...migrations.matchAll(/function private\.audit_action_area[\s\S]*?\$\$([\s\S]*?)\$\$/g)].at(-1)?.[1] ?? "";
  const inDatabase: Record<string, string> = {};
  for (const [, list, area] of body.matchAll(/when p_action (?:in \(|= )([\s\S]*?)\)? then '(\w+)'/g)) {
    for (const [, name] of list.matchAll(/'(\w+)'/g)) inDatabase[name] = area;
  }
  assert.deepEqual(inDatabase, Object.fromEntries(names.map((n) => [n, AUDIT_ACTIONS[n].area])));
});

test("each action's id argument exists in its database function", () => {
  for (const name of names) {
    const action = AUDIT_ACTIONS[name] as { subject?: readonly [string, string] };
    if (!action.subject) continue;
    const args = [...migrations.matchAll(new RegExp(`function public\\.${name}\\(([\\s\\S]*?)\\)\\s*\\nreturns`, "g"))].at(-1)?.[1] ?? "";
    const type = action.subject[1] === "profile" ? "text" : "uuid";
    assert.match(args, new RegExp(`${action.subject[0]}\\s+${type}`), name);
  }
});

test("every admin write the website makes is audited when it is refused", () => {
  const code = ["admin-actions", "admin-settings-actions", "admin-notification-actions", "admin-support-actions", "admin-support", "admin", "admin-audit"].map((f) => read(`./services/${f}.ts`)).join("\n");
  // Reading and archiving only change the admin's own list (specs 0018 and 0019).
  const reads = /^admin_(list|get|audit_overview|payment_|report|dashboard|customer_|worker_|system_|search|price_history|record_failure|mark_notifications_read$|mark_all_notifications_read$|archive_notification$|support_overview$|mark_ticket_read$)/;
  const missing = [...code.matchAll(/rpc\(\s*"(admin_\w+)"/g)]
    .map((m) => m[1])
    .filter((n) => !names.includes(n as AuditAction) && !reads.test(n));
  assert.deepEqual([...new Set(missing)], []);
});

test("only writes to audited actions are recognised", () => {
  const api = "https://x.supabase.co/rest/v1";
  assert.equal(auditedAction(`${api}/rpc/admin_record_refund`, "POST"), "admin_record_refund");
  assert.equal(auditedAction(`${api}/categories?id=eq.1`, "PATCH"), "categories");
  assert.equal(auditedAction(`${api}/categories?select=*`, "GET"), null);
  assert.equal(auditedAction(`${api}/rpc/admin_list_audit_events`, "POST"), null);
  // Reporting a failure must never report itself.
  assert.equal(auditedAction(`${api}/rpc/admin_record_failure`, "POST"), null);
  assert.equal(auditedAction(`${api}/rpc/constructor`, "POST"), null);
});

test("a report holds the code and one id, never the message or the other arguments", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const body = JSON.stringify({ p_payment_id: id, p_reason: "Call +251911234567" });
  const answer = JSON.stringify({ code: "DW005", message: "Secret text", details: "Selam" });
  assert.deepEqual(failureFrom("admin_record_refund", body, answer), failureArgs("admin_record_refund", "DW005", { type: "payment", value: id }));
  assert.deepEqual(failureFrom("admin_record_refund", undefined, "<html>"), failureArgs("admin_record_refund", "unknown"));
  assert.equal(failureFrom("admin_update_customer", '{"p_id":"someone@example.com"}', answer).p_profile_id, null);
  assert.equal(failureFrom("admin_save_worker", body, '{"code":"a long, odd code with words"}').p_code, "unknown");
});
