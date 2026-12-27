import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SUPPORT_TEXT } from "./constants.ts";
import {
  adminTicketFromJson,
  customerError,
  FILE_MAX_BYTES,
  fileKind,
  handledCategories,
  isNarrowed,
  mayUseSupport,
  MONEY_CATEGORIES,
  myTicketFromJson,
  myTicketFromRow,
  NO_TICKET_FILTERS,
  readFileIds,
  readText,
  readTicketFilters,
  reopenStatus,
  seenMessageId,
  statusChoices,
  subjectOf,
  supportOverviewFromJson,
  ticketArgs,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  ticketCode,
  ticketFromRow,
  ticketIdFromParam,
  ticketsHref,
  ticketTabs,
} from "./support.ts";

const ADMIN = { permissions: ["workers", "customers"] } as const;
const FINANCE = { permissions: ["finance"] } as const;
const sql = readFileSync(new URL("../supabase/migrations/0024_support_tickets.sql", import.meta.url), "utf8").replaceAll("\r\n", "\n");

test("categories, priorities and statuses are the ones in the database, and each has words", () => {
  const checked = (column: string) => {
    const values = new RegExp(`\\n  ${column} +text not null[^\\n]*check \\(${column} in\\s*\\(([^)]*)\\)`).exec(sql)?.[1] ?? "";
    return [...values.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
  };
  assert.deepEqual(checked("category"), [...TICKET_CATEGORIES].sort());
  assert.deepEqual(checked("priority"), [...TICKET_PRIORITIES].sort());
  assert.deepEqual(checked("status"), [...TICKET_STATUSES].sort());
  assert.deepEqual(Object.keys(SUPPORT_TEXT.categories).sort(), [...TICKET_CATEGORIES].sort());
  assert.deepEqual(Object.keys(SUPPORT_TEXT.statuses), [...TICKET_STATUSES]);
});

test("codes and ids", () => {
  assert.equal(ticketCode(142), "#TK-00142");
  assert.equal(ticketCode(1234567), "#TK-1234567");
  assert.deepEqual([ticketIdFromParam("142"), ticketIdFromParam("0"), ticketIdFromParam("1e3"), ticketIdFromParam(["7", "8"]), ticketIdFromParam(undefined)], [142, null, null, 7, null]);
});

test("filters: only known values, and the address keeps them", () => {
  assert.deepEqual(readTicketFilters({}), NO_TICKET_FILTERS);
  const f = readTicketFilters({ q: " TK-00142 ", state: "finished", category: "refund", priority: "high", assignee: "me", sort: "oldest" });
  assert.equal(ticketsHref("/s", f, { page: 2, ticket: 9 }), "/s?q=TK-00142&state=finished&category=refund&priority=high&assignee=me&sort=oldest&page=2&ticket=9");
  assert.deepEqual(readTicketFilters({ state: "constructor", category: "x", priority: "x", assignee: "a' or 1=1", sort: "x" }), NO_TICKET_FILTERS);
  assert.equal(readTicketFilters({ assignee: "user_2abC" }).assignee, "user_2abC");
  assert.equal(readTicketFilters({ q: "a".repeat(500) }).q.length, 80);
  assert.deepEqual([isNarrowed(f), isNarrowed({ ...NO_TICKET_FILTERS, sort: "oldest" })], [true, false]);
  assert.deepEqual(ticketArgs(NO_TICKET_FILTERS), { p_search: null, p_state: null, p_category: null, p_priority: null, p_assignee: null, p_sort: "newest" });
});

test("tabs: exactly one is current, other filters stay, and finance has no complaints", () => {
  const current = (f: Record<string, string>) => ticketTabs(readTicketFilters(f), null, ADMIN).filter((t) => t.current).map((t) => t.key);
  assert.deepEqual(current({}), ["all"]);
  assert.deepEqual(current({ category: "worker_complaint" }), ["complaints"]);
  assert.deepEqual(current({ category: "worker_complaint", state: "open" }), ["open"]);
  assert.deepEqual(current({ category: "refund" }), ["all"]);
  assert.deepEqual(current({ state: "closed" }), []);
  const [all] = ticketTabs(readTicketFilters({ category: "worker_complaint", priority: "high" }), null, ADMIN);
  assert.deepEqual([all.filters.category, all.filters.priority], [null, "high"]);
  assert.ok(!ticketTabs(NO_TICKET_FILTERS, null, FINANCE).some((t) => t.key === "complaints"));
});

test("roles: finance only has the money categories", () => {
  assert.deepEqual(handledCategories(ADMIN), TICKET_CATEGORIES);
  assert.deepEqual(handledCategories(FINANCE), MONEY_CATEGORIES);
  assert.deepEqual([mayUseSupport(FINANCE), mayUseSupport({ permissions: ["workers"] })], [true, false]);
});

test("figures: a change only when there is an earlier period, and an odd answer is refused", () => {
  const answer = { total: 142, open: 24, in_progress: 5, pending_customer: 18, finished: 95, high: 20, complaints: null, created_now: 28, created_before: 25, finished_now: 3, finished_before: 0, admins: [{ id: "user_a", name: "Sara" }, { name: "x" }] };
  const o = supportOverviewFromJson(answer)!;
  assert.deepEqual([o.createdChange, o.finishedChange, o.complaints, o.admins], [12, null, null, [{ id: "user_a", name: "Sara" }]]);
  assert.equal(supportOverviewFromJson({ ...answer, open: "many" }), null);
  assert.equal(supportOverviewFromJson(null), null);
});

const row = { id: "142", subject: "Payment failed", category: "payment", priority: "high", status: "open", created_at: "2026-12-10T11:32:00Z", customer_name: "Selam", customer_image_url: null, assignee_name: null, unread: true, total_count: 1 };

test("rows: an unknown value is skipped", () => {
  assert.equal(ticketFromRow(row)?.id, 142);
  assert.equal(ticketFromRow({ ...row, status: "lost" }), null);
  assert.equal(ticketFromRow({ ...row, category: "constructor" }), null);
  assert.equal(myTicketFromRow({ ...row, category: "x" }), null);
});

const message = (id: number, side: string, author: string | null = null) => ({ id, side, body: "Hi", created_at: "2026-12-10T11:32:00Z", author, files: [] });

test("an admin's ticket: Seen is under the newest reply the customer read", () => {
  const json = { ...row, customer: { id: null, name: "Selam", email: "s@example.com", phone: null, image_url: null }, assignee: null, worker: null, payment_linked: true, payment: null, customer_read: 4, message_count: 5, messages: [message(1, "customer"), message(2, "support", "Sara"), message(4, "customer"), message(5, "support")], notes: [] };
  const t = adminTicketFromJson(json)!;
  assert.deepEqual([t.payment, t.paymentLinked, t.customer.phone, seenMessageId(t)], [null, true, null, 2]);
  assert.equal(seenMessageId({ ...t, customerRead: 0 }), null);
  assert.equal(adminTicketFromJson({ ...json, priority: "urgent" }), null);
});

test("a customer's ticket never carries an admin's name, a note, the priority or the assignee", () => {
  const t = myTicketFromJson({ ...row, messages: [message(1, "support", "Sara Admin")], notes: [{ body: "secret" }], assignee: { name: "Sara Admin" }, can_reply: true })!;
  const all = JSON.stringify(t);
  assert.ok(!/Sara|secret|high|assignee|notes/.test(all), all);
  assert.equal(t.canReply, true);
});

test("status choices follow the rules of the database", () => {
  assert.deepEqual(statusChoices("open"), ["open", "in_progress", "pending_customer"]);
  assert.ok(!statusChoices("in_progress").includes("open"));
  assert.deepEqual(statusChoices("closed"), ["closed"]);
  const assignee = { id: "user_a", name: "Sara" };
  assert.deepEqual(
    [reopenStatus({ status: "resolved", assignee }), reopenStatus({ status: "resolved", assignee: null }), reopenStatus({ status: "closed", assignee })],
    ["in_progress", "open", "open"],
  );
});

test("text and files from the browser are checked", () => {
  assert.equal(readText("  a\r\nb ", 1, 4), "a\nb");
  assert.deepEqual([readText("   ", 1, 10), readText("ab", 3, 10), readText("abcd", 1, 3), readText(5, 1, 3)], [null, null, null, null]);
  assert.equal(readText("😀😀😀", 3, 3), "😀😀😀");
  const id = "00000000-0000-4000-8000-000000000001";
  assert.deepEqual([readFileIds([id]), readFileIds([id, id, id, id]), readFileIds(["x"]), readFileIds("x")], [[id], null, null, null]);
  assert.equal(fileKind({ type: "application/pdf", size: FILE_MAX_BYTES + 1 }), "size");
  assert.deepEqual(["application/pdf", "image/jpeg", "image/svg+xml", "text/html", ""].map((type) => fileKind({ type, size: 10 })), ["pdf", "image", "type", "type", "type"]);
});

test("the form asks for a payment or a worker only when it fits, and errors have words", () => {
  assert.deepEqual([subjectOf("payment"), subjectOf("worker_complaint"), subjectOf("general"), subjectOf(null)], ["payment", "worker", null, null]);
  for (const code of ["42501", "PT429", "P0002", "22023", "DW004", "DW029", "DW030", "DW032", "DW033", undefined]) {
    assert.ok(SUPPORT_TEXT.customer.errors[customerError(code)]);
  }
});
