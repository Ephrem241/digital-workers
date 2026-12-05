/**
 * Supabase project settings. Both values are public by design (the
 * publishable key only grants what RLS allows). Never put the service-role or
 * secret key in a NEXT_PUBLIC_ variable, and never use it in this app.
 *
 * Returns null when the project is not configured yet, so the site still runs
 * and the account pages say accounts are unavailable instead of crashing.
 */
export function getSupabaseConfig(): { url: string; key: string } | null {
  // Referenced literally so Next.js can inline them into browser bundles.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}
