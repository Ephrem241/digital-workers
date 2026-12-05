/**
 * Pure authentication helpers: redirect-target checks and form validation.
 * No Supabase or Next.js imports, so this file can be unit-tested directly.
 */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72; // bcrypt, used by Supabase Auth, ignores bytes past 72.
export const FULL_NAME_MAX_LENGTH = 80;

/** Where a signed-in customer lands when no return path was given. */
export const DEFAULT_AFTER_LOGIN = "/account";

/**
 * Turn an untrusted `next` value (from a query string or form) into a path on
 * this site, so login can return the customer to where they were without
 * becoming an open redirect. Anything that could leave the site falls back.
 */
export function safeNextPath(raw: unknown, fallback: string = DEFAULT_AFTER_LOGIN): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 512) return fallback;
  // Must be a root-relative path. "//host" and "/\host" are protocol-relative
  // in browsers; control characters can smuggle either past simple checks.
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;

  const base = "http://localhost";
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base) return fallback;
  // Never send someone back into the auth flow itself.
  if (AUTH_PATHS.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) {
    return fallback;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/auth"];

/**
 * Paths that need a signed-in user. For /admin this only sends signed-out
 * visitors to log in; the admin role is checked on the server (requireAdmin)
 * and in the database (is_admin()).
 */
export function isProtectedPath(pathname: string): boolean {
  return (
    pathname === "/account"
    || pathname.startsWith("/account/")
    || pathname === "/admin"
    || pathname.startsWith("/admin/")
  );
}

/** Paths a signed-in customer has no reason to see (they go to `next` instead). */
export function isGuestOnlyPath(pathname: string): boolean {
  return pathname === "/login" || pathname === "/signup";
}

export type AuthField = "fullName" | "email" | "password" | "confirmPassword";
export type FieldErrorCode =
  | "required"
  | "emailInvalid"
  | "nameTooLong"
  | "passwordTooShort"
  | "passwordTooLong"
  | "passwordMismatch";
export type FieldErrors = Partial<Record<AuthField, FieldErrorCode>>;

// Deliberately simple: Supabase does the real check by sending an email.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function normalizeEmail(value: unknown): string {
  return str(value).trim().toLowerCase();
}

function checkEmail(email: string): FieldErrorCode | undefined {
  if (!email) return "required";
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return "emailInvalid";
  return undefined;
}

export function normalizeFullName(value: unknown): string {
  return str(value).trim().replace(/\s+/g, " ");
}

function checkFullName(fullName: string): FieldErrorCode | undefined {
  if (!fullName) return "required";
  if (fullName.length > FULL_NAME_MAX_LENGTH) return "nameTooLong";
  return undefined;
}

function checkNewPassword(password: string): FieldErrorCode | undefined {
  if (!password) return "required";
  if (password.length < PASSWORD_MIN_LENGTH) return "passwordTooShort";
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_LENGTH) return "passwordTooLong";
  return undefined;
}

function compact(errors: FieldErrors): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as FieldErrors;
}

export function validateLogin(input: { email: unknown; password: unknown }) {
  const email = normalizeEmail(input.email);
  const password = str(input.password);
  const errors = compact({
    email: checkEmail(email),
    password: password ? undefined : "required",
  });
  return { email, password, errors };
}

export function validateSignup(input: { fullName: unknown; email: unknown; password: unknown }) {
  const fullName = normalizeFullName(input.fullName);
  const email = normalizeEmail(input.email);
  const password = str(input.password);
  const errors = compact({
    fullName: checkFullName(fullName),
    email: checkEmail(email),
    password: checkNewPassword(password),
  });
  return { fullName, email, password, errors };
}

/** Changing the account name on /account/profile. Same rules as sign-up. */
export function validateFullName(input: { fullName: unknown }) {
  const fullName = normalizeFullName(input.fullName);
  return { fullName, errors: compact({ fullName: checkFullName(fullName) }) };
}

export function validateEmailOnly(input: { email: unknown }) {
  const email = normalizeEmail(input.email);
  return { email, errors: compact({ email: checkEmail(email) }) };
}

export function validateNewPassword(input: { password: unknown; confirmPassword: unknown }) {
  const password = str(input.password);
  const confirmPassword = str(input.confirmPassword);
  const errors = compact({
    password: checkNewPassword(password),
    confirmPassword: !confirmPassword
      ? "required"
      : confirmPassword !== password
        ? "passwordMismatch"
        : undefined,
  });
  return { password, errors };
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

export type AuthErrorKind =
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "rateLimited"
  | "weakPassword"
  | "samePassword"
  | "alreadyRegistered"
  | "generic";

/**
 * Map a Supabase Auth error to a message key. Unknown errors become
 * "generic" so internal details never reach the page.
 */
export function authErrorKind(error: { code?: string; status?: number } | null | undefined): AuthErrorKind {
  if (!error) return "generic";
  switch (error.code) {
    case "invalid_credentials":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "rateLimited";
    case "weak_password":
      return "weakPassword";
    case "same_password":
      return "samePassword";
    case "user_already_exists":
    case "email_exists":
      return "alreadyRegistered";
  }
  if (error.status === 429) return "rateLimited";
  return "generic";
}
