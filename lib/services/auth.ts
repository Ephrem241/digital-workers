import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { CurrentUser } from "@/types";

/**
 * The signed-in customer, or null. Reads the session cookie, so call it only
 * inside a <Suspense> boundary (Cache Components) and never cache the result
 * across users.
 *
 * Uses getUser(), which asks Supabase Auth to confirm the session, rather
 * than trusting the cookie. The name comes from the profiles table (RLS: a
 * customer can read only their own row).
 *
 * Wrapped in React's cache(), which de-duplicates calls within one request
 * only (for example the greeting and the page body), never across requests.
 */
export const getCurrentUser = cache(async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const user = data.user;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  const metaName = user.user_metadata?.full_name;
  return {
    id: user.id,
    email: user.email ?? "",
    fullName: profile?.full_name || (typeof metaName === "string" ? metaName : ""),
    createdAt: user.created_at ?? null,
  };
});

/**
 * Lightweight check for page chrome (the header): is someone signed in?
 * Verifies the JWT (locally when the project uses asymmetric signing keys)
 * without a database read. Not an authorization check.
 */
export async function getSessionSummary(): Promise<{ signedIn: boolean }> {
  const supabase = await createClient();
  if (!supabase) return { signedIn: false };
  const { data } = await supabase.auth.getClaims();
  return { signedIn: Boolean(data?.claims?.sub) };
}
