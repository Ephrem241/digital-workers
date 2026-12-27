import { test } from "node:test";
import assert from "node:assert/strict";
import { AFTER_LOGIN_ROUTE, afterLoginPath, authPageHref, DEFAULT_AFTER_LOGIN, isGuestOnlyPath, isProtectedPath, safeNextPath, validateFullName } from "./auth.ts";

test("safeNextPath keeps same-site paths with query and hash", () => {
  assert.equal(safeNextPath("/workers/w-1#contact"), "/workers/w-1#contact");
  assert.equal(safeNextPath("/browse?category=nannies&page=2"), "/browse?category=nannies&page=2");
});

test("safeNextPath rejects anything that could leave the site", () => {
  for (const bad of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
    "evil.example",
    "",
    undefined,
    null,
    42,
    ["/account"],
    `/${"a".repeat(600)}`,
  ]) {
    assert.equal(safeNextPath(bad), DEFAULT_AFTER_LOGIN, String(bad));
  }
});

test("safeNextPath never returns into the auth pages", () => {
  assert.equal(safeNextPath("/login?next=/account"), DEFAULT_AFTER_LOGIN);
  assert.equal(safeNextPath("/signup"), DEFAULT_AFTER_LOGIN);
  assert.equal(safeNextPath("/auth/confirm?code=x"), DEFAULT_AFTER_LOGIN);
  assert.equal(safeNextPath("/authors"), "/authors");
});

test("safeNextPath uses the given fallback", () => {
  assert.equal(safeNextPath("//x", "/"), "/");
});

test("protected and guest-only paths", () => {
  assert.equal(isProtectedPath("/account"), true);
  assert.equal(isProtectedPath("/account/password"), true);
  assert.equal(isProtectedPath("/accounts"), false);
  assert.equal(isProtectedPath("/admin"), true);
  assert.equal(isProtectedPath("/admin/workers/new"), true);
  assert.equal(isProtectedPath("/administrator"), false);
  assert.equal(isProtectedPath("/workers/1"), false);
  assert.equal(isGuestOnlyPath("/login"), true);
  assert.equal(isGuestOnlyPath("/signup"), true);
  assert.equal(isGuestOnlyPath("/forgot-password"), false);
  // Clerk's sub steps stay reachable while signed in mid flow.
  assert.equal(isGuestOnlyPath("/signup/verify-email-address"), false);
  assert.equal(isGuestOnlyPath("/login/factor-one"), false);
});

test("validateFullName: trims, collapses spaces and applies the name limits", () => {
  assert.deepEqual(validateFullName({ fullName: "  Hana   Bekele " }), { fullName: "Hana Bekele", errors: {} });
  assert.deepEqual(validateFullName({ fullName: "   " }).errors, { fullName: "required" });
  assert.deepEqual(validateFullName({ fullName: undefined }).errors, { fullName: "required" });
  assert.deepEqual(validateFullName({ fullName: "a".repeat(81) }).errors, { fullName: "nameTooLong" });
  assert.deepEqual(validateFullName({ fullName: "a".repeat(80) }).errors, {});
});

test("afterLoginPath picks the page by role unless a safe return path was given", () => {
  for (const next of [undefined, null, "", DEFAULT_AFTER_LOGIN, "https://evil.example", "//evil.example", "/login"]) {
    assert.equal(afterLoginPath(next), AFTER_LOGIN_ROUTE, String(next));
  }
  assert.equal(afterLoginPath("/workers/w-1#contact"), "/workers/w-1#contact");
  assert.equal(afterLoginPath("/admin/workers"), "/admin/workers");
  assert.equal(afterLoginPath("/account/contacts"), "/account/contacts");
});

test("authPageHref links the two auth pages and keeps a safe next", () => {
  assert.equal(authPageHref("login", undefined), "/login");
  assert.equal(authPageHref("signup", DEFAULT_AFTER_LOGIN), "/signup");
  assert.equal(authPageHref("signup", "/workers/w-1"), "/signup?next=%2Fworkers%2Fw-1");
  assert.equal(authPageHref("login", "/browse?category=nannies"), "/login?next=%2Fbrowse%3Fcategory%3Dnannies");
});

test("authPageHref drops unsafe next values", () => {
  for (const next of ["https://evil.example", "//evil.example", "/login", "/signup/verify"]) {
    assert.equal(authPageHref("login", next), "/login");
  }
});
