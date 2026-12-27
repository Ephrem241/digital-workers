/**
 * Files of support messages, for customers and admins (spec 0019). Deploy
 * with verify_jwt = false (Supabase's own check would reject Clerk tokens);
 * the caller's Clerk token goes to Supabase, where the database decides.
 *
 * Body, one of:
 * - { step: "start", name, contentType, size } → { id, uploadUrl, headers }
 * - { step: "check", id } → { ok: true }, after the upload. The file is copied
 *   to a key no upload URL can write to, and the copy is checked: the URL
 *   still works for minutes, so the uploaded file itself could be swapped.
 * - { step: "open", ids } → { urls: { [id]: url } }. Files the caller may not
 *   see are left out. Links last 5 minutes and are never cached.
 */
import { bearerToken, corsHeaders, json, serviceClient, userClient } from "../_shared/http.ts";
import { allowedOrigin, UPLOAD_URL_SECONDS, VIEW_URL_SECONDS } from "../_shared/media-rules.ts";
import { copyObject, presignGet, presignPut, r2FromEnv, readStart } from "../_shared/r2.ts";
import { isSupportKey, isWhatItClaims, readSupportRequest, START_BYTES, storedHeaders } from "../_shared/support-rules.ts";

const UPLOAD_CACHE = "private, no-store";

/** The database's answer as an HTTP status. */
const STATUS: Record<string, number> = { "42501": 403, "22023": 422, PT429: 429 };

Deno.serve(async (req) => {
  const cors = corsHeaders(allowedOrigin(req.headers.get("Origin"), Deno.env.get("SITE_ORIGINS")));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);

  const token = bearerToken(req);
  if (!token) return json({ error: "unauthorized" }, 401, cors);
  const parsed = readSupportRequest(await req.json().catch(() => null));
  if (!parsed.ok) return json({ error: parsed.error }, parsed.status, cors);
  const request = parsed.value;

  const r2 = r2FromEnv();
  if (!r2) return json({ error: "not_configured" }, 500, cors);
  const supabase = userClient(token);
  const refused = (error: { code?: string }) => json({ error: "refused" }, STATUS[error.code ?? ""] ?? 500, cors);

  if (request.step === "start") {
    const { data, error } = await supabase.rpc("start_support_upload", {
      p_name: request.name,
      p_type: request.contentType,
      p_size: request.size,
    });
    if (error) return refused(error);
    const row = (data as { id: string; upload_key: string }[] | null)?.[0];
    if (!row || !isSupportKey(row.upload_key)) return json({ error: "server" }, 500, cors);
    const uploadUrl = await presignPut(r2, r2.privateBucket, row.upload_key, {
      contentType: request.contentType,
      size: request.size,
      cacheControl: UPLOAD_CACHE,
      expiresIn: UPLOAD_URL_SECONDS,
    });
    // Send exactly these with the PUT (they are signed); the browser sets Content-Length.
    const headers = { "Content-Type": request.contentType, "Cache-Control": UPLOAD_CACHE };
    return json({ id: row.id, uploadUrl, headers }, 200, cors);
  }

  if (request.step === "check") {
    const { data, error } = await supabase.rpc("claim_my_support_upload", { p_id: request.id });
    if (error) return refused(error);
    const file = (data as { upload_key: string; object_key: string; file_name: string; content_type: string; size_bytes: number }[] | null)?.[0];
    if (!file) return json({ error: "not_found" }, 404, cors);

    let good = false;
    try {
      const copy = { bucket: r2.privateBucket, key: file.object_key };
      await copyObject(r2, { bucket: r2.privateBucket, key: file.upload_key }, copy, storedHeaders(file.content_type, file.file_name));
      const start = await readStart(r2, copy.bucket, copy.key, START_BYTES);
      good = start.size === file.size_bytes && isWhatItClaims(start.bytes, file.content_type);
    } catch (e) {
      console.error("support-files: check failed", e instanceof Error ? e.message : "unknown");
    }
    // Refused: the row goes, and the database queues the delete of both objects.
    const { error: finishError } = await serviceClient().rpc("finish_support_upload", { p_id: request.id, p_ok: good });
    if (finishError) return json({ error: "server" }, 500, cors);
    return good ? json({ ok: true }, 200, cors) : json({ error: "bad_file" }, 422, cors);
  }

  const { data, error } = await supabase.rpc("support_attachment_keys", { p_ids: request.ids });
  if (error) return refused(error);
  const files = ((data ?? []) as { id: string; object_key: string }[]).filter((f) => isSupportKey(f.object_key));
  const urls = Object.fromEntries(
    await Promise.all(
      files.map(async (f) => [f.id, await presignGet(r2, r2.privateBucket, f.object_key, VIEW_URL_SECONDS)] as const),
    ),
  );
  return json({ urls }, 200, cors);
});
