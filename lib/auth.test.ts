import { test } from "node:test";
import assert from "node:assert/strict";
import {
  authErrorKind,
  DEFAULT_AFTER_LOGIN,
  isGuestOnlyPath,
  isProtectedPath,
  safeNextPath,
  validateLogin,
  validateNewPassword,
  validateFullName,
  validateSignup,
} from "./auth.ts";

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
});

test("validateLogin normalises email and requires both fields", () => {
  assert.deepEqual(validateLogin({ email: "  Abebe@Example.COM ", password: "x" }), {
    email: "abebe@example.com",
    password: "x",
    errors: {},
  });
  assert.deepEqual(validateLogin({ email: "", password: null }).errors, {
    email: "required",
    password: "required",
  });
  assert.equal(validateLogin({ email: "not-an-email", password: "x" }).errors.email, "emailInvalid");
});

test("validateSignup checks name, email and password length", () => {
  const ok = validateSignup({ fullName: "  Hana   Tesfaye ", email: "hana@example.com", password: "longenough" });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.fullName, "Hana Tesfaye");

  assert.deepEqual(validateSignup({ fullName: " ", email: "x", password: "short" }).errors, {
    fullName: "required",
    email: "emailInvalid",
    password: "passwordTooShort",
  });
  assert.equal(
    validateSignup({ fullName: "a".repeat(81), email: "a@b.co", password: "longenough" }).errors.fullName,
    "nameTooLong",
  );
  // 72-byte limit counts bytes, not characters (Ethiopic letters are 3 bytes).
  assert.equal(
    validateSignup({ fullName: "A", email: "a@b.co", password: "ሀ".repeat(25) }).errors.password,
    "passwordTooLong",
  );
});

test("validateNewPassword requires a matching confirmation", () => {
  assert.deepEqual(validateNewPassword({ password: "longenough", confirmPassword: "longenough" }).errors, {});
  assert.deepEqual(validateNewPassword({ password: "longenough", confirmPassword: "different" }).errors, {
    confirmPassword: "passwordMismatch",
  });
});

test("authErrorKind maps Supabase codes and hides unknown ones", () => {
  assert.equal(authErrorKind({ code: "invalid_credentials", status: 400 }), "invalidCredentials");
  assert.equal(authErrorKind({ code: "email_not_confirmed" }), "emailNotConfirmed");
  assert.equal(authErrorKind({ code: "over_email_send_rate_limit" }), "rateLimited");
  assert.equal(authErrorKind({ status: 429 }), "rateLimited");
  assert.equal(authErrorKind({ code: "email_exists" }), "alreadyRegistered");
  assert.equal(authErrorKind({ code: "unexpected_failure", status: 500 }), "generic");
  assert.equal(authErrorKind(null), "generic");
});

test("validateFullName: trims, collapses spaces and applies the sign-up limits", () => {
  assert.deepEqual(validateFullName({ fullName: "  Hana   Bekele " }), { fullName: "Hana Bekele", errors: {} });
  assert.deepEqual(validateFullName({ fullName: "   " }).errors, { fullName: "required" });
  assert.deepEqual(validateFullName({ fullName: undefined }).errors, { fullName: "required" });
  assert.deepEqual(validateFullName({ fullName: "a".repeat(81) }).errors, { fullName: "nameTooLong" });
  assert.deepEqual(validateFullName({ fullName: "a".repeat(80) }).errors, {});
});
