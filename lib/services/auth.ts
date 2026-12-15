import "server-only";
import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { isClerkConfigured } from "@/lib/clerk";
import { createClient } from "@/lib/supabase/server";
import type { CurrentUser } from "@/types";

/**
 * The signed-in customer, or null. Reads the Clerk session, so call it only
 * inside a <Suspense> boundary (Cache Components) and never cache the result
 * across users.
 *
 * Clerk is the source of truth for the session; the profile row lives in
 * Postgres. `ensure_profile()` creates it on first use when the Clerk webhook
 * has not arrived yet (role is always the column default, `customer`). A
 * soft deleted profile is invisible to its owner (RLS), so that user is
 * treated as signed out.
 *
 * Wrapped in React's cache(), which de-duplicates calls within one request
 * only, never across requests.
 */
export const getCurrentUser = cache(async function getCurrentUser(): Promise<CurrentUser | null> {
  if (!isClerkConfigured()) return null;
  const { userId } = await auth();
  if (!userId) return null;

  const supabase = await createClient();
  if (!supabase) return null;

  const ensured = await supabase.rpc("ensure_profile");
  if (ensured.error) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, created_at")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return null;

  // The webhook fills the email; until it arrives, ask Clerk for this page only.
  let email = profile.email ?? "";
  if (!email) {
    const user = await currentUser();
    email = user?.primaryEmailAddress?.emailAddress ?? "";
  }

  return {
    id: profile.id,
    email,
    fullName: profile.full_name ?? "",
    createdAt: profile.created_at ?? null,
  };
});

/**
 * Lightweight check for page chrome (the header): is someone signed in?
 * Reads the verified Clerk session without a database read. Not an
 * authorization check.
 */
export async function getSessionSummary(): Promise<{ signedIn: boolean }> {
  if (!isClerkConfigured()) return { signedIn: false };
  const { isAuthenticated } = await auth();
  return { signedIn: isAuthenticated };
}

/**
 * The signed-in Clerk user id (`user_...`), or null when signed out or when
 * accounts are off. For Server Actions and services that only need the id;
 * the database still decides access from the token it verifies.
 */
export async function getSignedInUserId(): Promise<string | null> {
  if (!isClerkConfigured()) return null;
  const { userId } = await auth();
  return userId ?? null;
}
