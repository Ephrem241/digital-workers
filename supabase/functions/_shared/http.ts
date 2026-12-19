/** Small response helpers shared by the Edge Functions. */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.1";

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** The project's public key: the new publishable key, else the legacy anon key. */
function publicKey(): string {
  const keys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (keys) {
    try {
      const parsed = JSON.parse(keys) as Record<string, string>;
      const first = parsed.default ?? Object.values(parsed)[0];
      if (first) return first;
    } catch {
      // fall through to the legacy key
    }
  }
  return env("SUPABASE_ANON_KEY");
}

/** The project's secret key: the new secret key, else the legacy service role key. */
function secretKey(): string {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (keys) {
    try {
      const parsed = JSON.parse(keys) as Record<string, string>;
      const first = parsed.default ?? Object.values(parsed)[0];
      if (first) return first;
    } catch {
      // fall through to the legacy key
    }
  }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}

/** A client acting as the caller: Supabase verifies their Clerk token and RLS applies. */
export function userClient(clerkToken: string): SupabaseClient {
  return createClient(env("SUPABASE_URL"), publicKey(), {
    accessToken: async () => clerkToken,
  });
}

/**
 * The service role client. Only for the two service role functions
 * (sync_clerk_user, the outbox functions); never with user input as SQL.
 */
export function serviceClient(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function bearerToken(req: Request): string | null {
  const header = req.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1] : null;
}

/** CORS for functions the admin pages call from the browser. `origin` is null when not allowed. */
export function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
