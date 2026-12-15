import { test } from "node:test";
import assert from "node:assert/strict";
import { fullName, primaryVerifiedEmail, syncArgsFromEvent } from "./clerk-user.ts";

const user = {
  id: "user_2abc",
  first_name: "  Hana ",
  last_name: "Tesfaye",
  primary_email_address_id: "idn_1",
  email_addresses: [
    { id: "idn_0", email_address: "old@example.com", verification: { status: "verified" } },
    { id: "idn_1", email_address: "  Hana@Example.COM ", verification: { status: "verified" } },
  ],
  updated_at: 1765800000000,
};

test("created and updated carry the verified primary email, name and updated_at", () => {
  assert.deepEqual(syncArgsFromEvent({ type: "user.created", data: user }), {
    p_event: "created",
    p_id: "user_2abc",
    p_email: "hana@example.com",
    p_full_name: "Hana Tesfaye",
    p_updated_at: 1765800000000,
  });
  assert.equal(syncArgsFromEvent({ type: "user.updated", data: user })?.p_event, "updated");
});

test("an unverified primary email is not stored", () => {
  const unverified = {
    ...user,
    email_addresses: [{ id: "idn_1", email_address: "x@example.com", verification: { status: "unverified" } }],
  };
  assert.equal(primaryVerifiedEmail(unverified), null);
  assert.equal(primaryVerifiedEmail({ ...user, primary_email_address_id: null }), null);
});

test("deleted needs only the id", () => {
  assert.deepEqual(syncArgsFromEvent({ type: "user.deleted", data: { id: "user_2abc", deleted: true } }), {
    p_event: "deleted",
    p_id: "user_2abc",
    p_email: null,
    p_full_name: "",
    p_updated_at: null,
  });
});

test("other events and bad ids are ignored", () => {
  assert.equal(syncArgsFromEvent({ type: "session.created", data: user }), null);
  assert.equal(syncArgsFromEvent({ type: "user.created", data: { ...user, id: "org_1" } }), null);
  assert.equal(syncArgsFromEvent(null), null);
});

test("names are trimmed, joined and cut to 80", () => {
  assert.equal(fullName({ first_name: null, last_name: null }), "");
  assert.equal(fullName({ first_name: "A", last_name: undefined }), "A");
  assert.equal(fullName({ first_name: "a".repeat(100) }).length, 80);
});
