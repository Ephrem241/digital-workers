/**
 * What only the server side knows, for the Settings pages (spec 0016): which
 * payment providers are installed, which secrets are set, and whether R2
 * answers. It returns secret NAMES with yes or no, never a value or part of
 * one. Deploy with verify_jwt = false; the caller's Clerk token goes to
 * Supabase, where the `finance` permission is the gate. Storage is only for
 * the `settings` permission.
 *
 * Called by the website's server, never by the browser, so it sends no CORS.
 */
import { bearerToken, json, userClient } from "../_shared/http.ts";
import { findProvider } from "../_shared/payments/registry.ts";
import { bucketAnswers, r2FromEnv } from "../_shared/r2.ts";

const isSet = (name: string): boolean => (Deno.env.get(name) ?? "").trim() !== "";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const token = bearerToken(req);
  if (!token) return json({ error: "unauthorized" }, 401);

  const supabase = userClient(token);
  // The database refuses this without the `finance` permission (42501).
  const { data, error } = await supabase.rpc("admin_provider_status");
  if (error) return error.code === "42501" ? json({ error: "forbidden" }, 403) : json({ error: "server" }, 500);

  const base = `${(Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "")}/functions/v1/payment-webhook`;
  const providers = ((data ?? []) as { code: string }[]).map(({ code }) => {
    const provider = findProvider(code);
    return {
      code,
      integrated: provider !== null,
      webhookUrl: `${base}/${encodeURIComponent(code)}`,
      secrets: (provider?.secretNames ?? []).map((name) => ({ name, set: isSet(name) })),
    };
  });

  const { data: maySeeStorage } = await supabase.rpc("has_admin_permission", { p_permission: "settings" });
  return json({ providers, storage: maySeeStorage === true ? await checkStorage() : null });
});

async function checkStorage() {
  const r2 = r2FromEnv();
  const [publicBucket, privateBucket] = r2
    ? await Promise.all([bucketAnswers(r2, r2.publicBucket), bucketAnswers(r2, r2.privateBucket)])
    : [false, false];
  return {
    publicBucket,
    privateBucket,
    mediaUrl: isSet("MEDIA_BASE_URL"),
    purge: isSet("CLOUDFLARE_ZONE_ID") && isSet("CLOUDFLARE_CACHE_PURGE_TOKEN"),
  };
}
