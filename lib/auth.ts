/**
 * Pure authentication helpers: redirect-target checks and the account name
 * rule. Sign in, sign up and passwords are handled by Clerk (spec 0004).
 * No Clerk, Supabase or Next.js imports, so this file can be unit-tested.
 */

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

/** Picks the page by role: /admin for admins, /account for customers. */
export const AFTER_LOGIN_ROUTE = "/auth/continue";

/**
 * Where to go once signed in: the safe return path when one was given,
 * otherwise the route that picks the page by role.
 */
export function afterLoginPath(next: unknown): string {
  const target = safeNextPath(next);
  return target === DEFAULT_AFTER_LOGIN ? AFTER_LOGIN_ROUTE : target;
}

const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/auth"];

export type AuthMode = "login" | "signup";

/**
 * Link to the sign in or create account page that keeps a safe return path,
 * for the tabs and the "Create Account" / "Sign In" line on the auth card.
 * The default return path is left out so the URL stays clean.
 */
export function authPageHref(mode: AuthMode, next: unknown): string {
  const path = mode === "login" ? "/login" : "/signup";
  const target = safeNextPath(next);
  return target === DEFAULT_AFTER_LOGIN ? path : `${path}?next=${encodeURIComponent(target)}`;
}

/**
 * Paths that need a signed-in user. For /admin this only sends signed-out
 * visitors to log in; the admin role is checked on the server (requireAdmin)
 * and in the database (has_admin_permission()).
 */
export function isProtectedPath(pathname: string): boolean {
  return (
    pathname === "/account"
    || pathname.startsWith("/account/")
    || pathname === "/admin"
    || pathname.startsWith("/admin/")
  );
}

/**
 * Paths a signed-in customer has no reason to see (they go to `next` instead).
 * Exactly /login and /signup: Clerk's own steps under them (for example
 * /signup/verify-email-address) must never be redirected mid flow.
 */
export function isGuestOnlyPath(pathname: string): boolean {
  return pathname === "/login" || pathname === "/signup";
}

export type AuthField = "fullName";
export type FieldErrorCode = "required" | "nameTooLong";
export type FieldErrors = Partial<Record<AuthField, FieldErrorCode>>;

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function normalizeFullName(value: unknown): string {
  return str(value).trim().replace(/\s+/g, " ");
}

function checkFullName(fullName: string): FieldErrorCode | undefined {
  if (!fullName) return "required";
  if (fullName.length > FULL_NAME_MAX_LENGTH) return "nameTooLong";
  return undefined;
}

function compact(errors: FieldErrors): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as FieldErrors;
}

/** Changing the account name on /account/profile. */
export function validateFullName(input: { fullName: unknown }) {
  const fullName = normalizeFullName(input.fullName);
  return { fullName, errors: compact({ fullName: checkFullName(fullName) }) };
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}
