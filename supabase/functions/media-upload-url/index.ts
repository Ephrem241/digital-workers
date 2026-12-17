/**
 * Upload URL for a worker photo (admins only). Deploy with verify_jwt = false
 * (Supabase's own check would reject Clerk tokens); the caller's Clerk token
 * goes to Supabase, where the `workers` permission is the gate (spec 0010).
 *
 * Body: { workerId, contentType, size }. Returns { uploadUrl, key, headers,
 * expiresIn }. The function picks the bucket and key; the client never does.
 */
import { bearerToken, json, userClient } from "../_shared/http.ts";
import {
  allowedOrigin,
  newPhotoKey,
  PHOTO_CACHE_CONTROL,
  readUploadRequest,
  UPLOAD_URL_SECONDS,
} from "../_shared/media-rules.ts";
import { presignPut, r2FromEnv } from "../_shared/r2.ts";

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

Deno.serve(async (req) => {
  const cors = corsHeaders(allowedOrigin(req.headers.get("Origin"), Deno.env.get("SITE_ORIGINS")));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);

  const token = bearerToken(req);
  if (!token) return json({ error: "unauthorized" }, 401, cors);

  const parsed = readUploadRequest(await req.json().catch(() => null));
  if (!parsed.ok) return json({ error: parsed.error }, parsed.status, cors);
  const { workerId, contentType, size } = parsed.value;

  const supabase = userClient(token);
  // Uploading a worker's photo needs the same permission as editing the worker.
  const { data: allowed, error: adminError } = await supabase.rpc("has_admin_permission", { p_permission: "workers" });
  if (adminError) return json({ error: "unauthorized" }, 401, cors);
  if (allowed !== true) return json({ error: "forbidden" }, 403, cors);

  const { data: rows, error: workerError } = await supabase.rpc("admin_get_worker", { p_id: workerId });
  if (workerError) return json({ error: "server" }, 500, cors);
  const worker = (rows as { is_listed: boolean }[] | null)?.[0];
  if (!worker) return json({ error: "not_found" }, 404, cors);
  // A hidden worker never keeps a photo (the database refuses one, DW007).
  if (!worker.is_listed) return json({ error: "worker_hidden" }, 409, cors);

  const r2 = r2FromEnv();
  if (!r2) return json({ error: "not_configured" }, 500, cors);

  const key = newPhotoKey(workerId, contentType, crypto.randomUUID());
  const uploadUrl = await presignPut(r2, r2.publicBucket, key, {
    contentType,
    size,
    cacheControl: PHOTO_CACHE_CONTROL,
    expiresIn: UPLOAD_URL_SECONDS,
  });

  return json(
    {
      uploadUrl,
      key,
      // Send exactly these with the PUT (they are signed); the browser sets Content-Length.
      headers: { "Content-Type": contentType, "Cache-Control": PHOTO_CACHE_CONTROL },
      expiresIn: UPLOAD_URL_SECONDS,
    },
    200,
    cors,
  );
});
