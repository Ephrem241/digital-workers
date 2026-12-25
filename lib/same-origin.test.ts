import { test } from "node:test";
import assert from "node:assert/strict";
import { isSameOrigin } from "./same-origin.ts";

const check = (h: Record<string, string>) => isSameOrigin(new Headers(h));

test("only a page of this site passes", () => {
  assert.equal(check({ origin: "https://a.example", host: "a.example" }), true);
  assert.equal(check({ origin: "https://a.example", host: "internal:3000", "x-forwarded-host": "a.example" }), true);
  assert.equal(check({ origin: "http://localhost:3000", host: "localhost:3000" }), true);
  assert.equal(check({ origin: "https://evil.example", host: "a.example" }), false);
  assert.equal(check({ origin: "null", host: "a.example" }), false);
  assert.equal(check({ host: "a.example" }), false);
});
