"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  authErrorKind,
  hasErrors,
  safeNextPath,
  validateEmailOnly,
  validateLogin,
  validateNewPassword,
  validateSignup,
  type FieldErrors,
} from "@/lib/auth";
import { AUTH_TEXT, ROUTES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import type { AuthFormState } from "@/types";

/*
 * Server Actions for customer authentication. They only talk to Supabase
 * Auth, which owns the real rules (password hashing, email confirmation, rate
 * limits, sessions), so the mobile app gets the same behaviour from the same
 * project. Every action re-validates its input; nothing from the browser is
 * trusted.
 */

const unavailable: AuthFormState = { status: "error", message: AUTH_TEXT.unavailableTitle };

function fieldState(errors: FieldErrors, values?: AuthFormState["values"]): AuthFormState {
  return {
    status: "error",
    message: AUTH_TEXT.errors.fixFields,
    fieldErrors: Object.fromEntries(
      Object.entries(errors).map(([field, code]) => [field, AUTH_TEXT.fieldErrors[code]]),
    ),
    values,
  };
}

function errorState(kind: ReturnType<typeof authErrorKind>, values?: AuthFormState["values"]): AuthFormState {
  const message =
    kind === "alreadyRegistered" ? AUTH_TEXT.errors.generic : AUTH_TEXT.errors[kind];
  return { status: "error", message, values };
}

/**
 * The site's own origin for links in emails. Prefer the configured value;
 * Supabase also checks redirect URLs against its allow-list.
 */
async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function confirmUrl(origin: string, next: string): string {
  return `${origin}${ROUTES.authConfirm}?next=${encodeURIComponent(next)}`;
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const next = safeNextPath(formData.get("next"));
  const { email, password, errors } = validateLogin({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (hasErrors(errors)) return fieldState(errors, { email });

  const supabase = await createClient();
  if (!supabase) return unavailable;

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return errorState(authErrorKind(error), { email });

  redirect(next);
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const next = safeNextPath(formData.get("next"));
  const { fullName, email, password, errors } = validateSignup({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (hasErrors(errors)) return fieldState(errors, { fullName, email });

  const supabase = await createClient();
  if (!supabase) return unavailable;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Display name only; the trigger copies it into profiles. Roles are
      // never read from user metadata.
      data: { full_name: fullName },
      emailRedirectTo: confirmUrl(await siteOrigin(), next),
    },
  });

  if (error) {
    const kind = authErrorKind(error);
    // Same answer whether or not the email is registered, so the form
    // cannot be used to find out who has an account.
    if (kind === "alreadyRegistered") return { status: "sent", values: { email } };
    return errorState(kind, { fullName, email });
  }

  // Email confirmation turned off in Supabase: the customer is signed in.
  if (data.session) redirect(next);
  return { status: "sent", values: { email } };
}

export async function requestPasswordReset(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const { email, errors } = validateEmailOnly({ email: formData.get("email") });
  if (hasErrors(errors)) return fieldState(errors, { email });

  const supabase = await createClient();
  if (!supabase) return unavailable;

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: confirmUrl(await siteOrigin(), ROUTES.accountPassword),
  });
  // Only rate limits are worth telling the customer about; any other outcome
  // looks the same, so the form does not reveal which emails have accounts.
  if (error && authErrorKind(error) === "rateLimited") return errorState("rateLimited", { email });
  return { status: "sent", values: { email } };
}

export async function updatePassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const { password, errors } = validateNewPassword({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (hasErrors(errors)) return fieldState(errors);

  const supabase = await createClient();
  if (!supabase) return unavailable;

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect(ROUTES.loginThen(ROUTES.accountPassword));

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return errorState(authErrorKind(error));

  redirect(`${ROUTES.account}?updated=password`);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  // Signs out this device only; other devices keep their sessions.
  if (supabase) await supabase.auth.signOut({ scope: "local" });
  redirect(ROUTES.home);
}
