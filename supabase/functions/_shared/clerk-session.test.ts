import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionArgsFromEvent } from "./clerk-session.ts";

const event = {
  type: "session.created",
  timestamp: 1765800000000,
  data: { id: "sess_1", user_id: "user_2abc", user: { email_addresses: [{ email_address: "x@example.com" }] } },
  event_attributes: { http_request: { client_ip: "203.0.113.7", user_agent: "Browser 1" } },
};

test("a sign-in carries the message id, person, time and address, and nothing else", () => {
  assert.deepEqual(sessionArgsFromEvent(event, "msg_1"), {
    p_source_id: "msg_1",
    p_event: "created",
    p_user_id: "user_2abc",
    p_at: "2025-12-15T12:00:00.000Z",
    p_ip: "203.0.113.7",
    p_user_agent: "Browser 1",
  });
});

test("every session event has its own name", () => {
  for (const name of ["removed", "ended", "revoked"]) {
    assert.equal(sessionArgsFromEvent({ ...event, type: `session.${name}` }, "m")?.p_event, name);
  }
});

test("other events, a missing id or a wrong user are ignored", () => {
  assert.equal(sessionArgsFromEvent({ ...event, type: "user.created" }, "m"), null);
  assert.equal(sessionArgsFromEvent({ ...event, type: "session.pending" }, "m"), null);
  assert.equal(sessionArgsFromEvent({ ...event, type: "constructor" }, "m"), null);
  assert.equal(sessionArgsFromEvent(event, ""), null);
  assert.equal(sessionArgsFromEvent({ ...event, data: { user_id: "x'; drop" } }, "m"), null);
  assert.equal(sessionArgsFromEvent(null, "m"), null);
});

test("missing request details are null", () => {
  const args = sessionArgsFromEvent({ type: "session.ended", data: { user_id: "user_2abc" } }, "m");
  assert.deepEqual([args?.p_at, args?.p_ip, args?.p_user_agent], [null, null, null]);
});
