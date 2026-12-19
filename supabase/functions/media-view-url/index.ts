/**
 * Links to private worker photos (admins only, spec 0011). Deploy with
 * verify_jwt = false (Supabase's own check would reject Clerk tokens); the
 * caller's Clerk token goes to Supabase, where the `workers` permission is
 * checked here and again by the function that reads the keys.
 *
 * Body: { photoIds: string[] } (1 to 100). Returns { urls: { [photoId]: url },
 * expiresIn }. A photo that no longer exists is left out. Never cached.
 */
import { bearerToken, corsHeaders, json, userClient } from "../_shared/http.ts";
import { allowedOrigin, isPhotoKey, readViewRequest, VIEW_URL_SECONDS } from "../_shared/media-rules.ts";
import { presignGet, r2FromEnv } from "../_shared/r2.ts";

Deno.serve(async (req) => {
  const cors = corsHeaders(allowedOrigin(req.headers.get("Origin"), Deno.env.get("SITE_ORIGINS")));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);

  const token = bearerToken(req);
  if (!token) return json({ error: "unauthorized" }, 401, cors);

  const photoIds = readViewRequest(await req.json().catch(() => null));
  if (!photoIds) return json({ error: "invalid" }, 400, cors);

  const supabase = userClient(token);
  const { data: allowed, error: adminError } = await supabase.rpc("has_admin_permission", { p_permission: "workers" });
  if (adminError) return json({ error: "unauthorized" }, 401, cors);
  if (allowed !== true) return json({ error: "forbidden" }, 403, cors);

  const { data: rows, error } = await supabase.rpc("admin_photo_keys", { p_ids: photoIds });
  if (error) return json({ error: "server" }, 500, cors);

  const r2 = r2FromEnv();
  if (!r2) return json({ error: "not_configured" }, 500, cors);

  const photos = ((rows ?? []) as { id: string; photo_key: string }[]).filter((row) => isPhotoKey(row.photo_key));
  const urls = Object.fromEntries(
    await Promise.all(
      photos.map(async (row) => [row.id, await presignGet(r2, r2.privateBucket, row.photo_key, VIEW_URL_SECONDS)] as const),
    ),
  );
  return json({ urls, expiresIn: VIEW_URL_SECONDS }, 200, cors);
});
