import "server-only";
import { auth } from "@clerk/nextjs/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { isClerkConfigured } from "@/lib/clerk";
import { getSupabaseConfig } from "./config";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers,
 * acting as the signed-in user: each request sends the user's Clerk session
 * token, which Supabase verifies (third party auth), so RLS applies with
 * `current_user_id()` = the Clerk user id. Signed out, it acts as `anon`.
 *
 * Create one per request; never store it in a module variable, and never use
 * it inside "use cache" (public cached reads use lib/supabase/public.ts).
 *
 * Returns null when Supabase is not configured.
 */
export async function createClient(options?: { headers?: Record<string, string>; fetch?: typeof fetch }) {
  const config = getSupabaseConfig();
  if (!config) return null;

  const getToken = isClerkConfigured() ? (await auth()).getToken : null;

  return createSupabaseClient(config.url, config.key, {
    accessToken: async () => (getToken ? await getToken() : null),
    global: options,
  });
}
