import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

/**
 * Supabase client with no session: it reads exactly what an anonymous
 * visitor may read (RLS role `anon`). Use it only for public data that may be
 * cached across requests (categories, the public worker list and profiles),
 * inside `"use cache"` functions. Because it never sees cookies, a cache
 * filled through it can only hold public data.
 *
 * Never use it for phone numbers, purchases or payments.
 * Returns null when Supabase is not configured.
 */
export function createPublicClient() {
  const config = getSupabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
