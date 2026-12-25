import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { clientIp, signClient, UNSIGNED_CLIENT } from "./audit-client.ts";

const SECRET = "test-secret-that-is-at-least-32-characters";
const now = new Date("2026-12-26T09:00:00Z");
const client = { userId: "user_a", ip: "203.0.113.7", userAgent: "Browser 1" };

test("the header holds the person, address, browser and time, with a signature over all of them", () => {
  const [body, signature] = signClient(client, now, SECRET).split(".");
  assert.deepEqual(JSON.parse(Buffer.from(body, "base64").toString()), { t: 1798275600, u: "user_a", ip: "203.0.113.7", ua: "Browser 1" });
  assert.equal(signature, createHmac("sha256", SECRET).update(body).digest("hex"));
  assert.notEqual(signClient({ ...client, userId: "user_b" }, now, SECRET).split(".")[1], signature);
});

test("without a usable secret nothing is signed", () => {
  assert.equal(signClient(client, now, undefined), UNSIGNED_CLIENT);
  assert.equal(signClient(client, now, "short"), UNSIGNED_CLIENT);
});

test("a very long browser name keeps the header under the database's 2,000 characters", () => {
  assert.ok(signClient({ ...client, userAgent: "é".repeat(5000) }, now, SECRET).length < 2000);
});

test("the address is the first one, and only when it is one", () => {
  const ip = (v?: string) => clientIp(new Headers(v ? { "x-forwarded-for": v } : {}));
  assert.equal(ip("203.0.113.7, 10.0.0.1"), "203.0.113.7");
  assert.equal(ip("2001:db8::1"), "2001:db8::1");
  assert.equal(ip("<script>"), null);
  assert.equal(ip(), null);
});
