/**
 * Outbox worker, run every minute by Supabase Cron (0010). Deploy with
 * verify_jwt = false; the `x-outbox-secret` header must equal the
 * OUTBOX_WORKER_SECRET secret (the same value is in Vault for the cron job).
 *
 * For each claimed `r2_delete_public` job: delete the R2 object (404 counts
 * as deleted), then purge its original and resized URLs from Cloudflare's
 * cache (skipped while CLOUDFLARE_ZONE_ID is unset). Both steps are safe to
 * repeat, so any failure retries the whole job; the database backs off and
 * marks it failed after 8 tries, shown to admins on /admin.
 */
import { json, serviceClient } from "../_shared/http.ts";
import { isPhotoKey, purgeUrls, safeEqual } from "../_shared/media-rules.ts";
import { deleteObject, purgeCache, r2FromEnv } from "../_shared/r2.ts";

const BATCH = 10;
/** Same as private.outbox_jobs.max_attempts (0010). */
const MAX_ATTEMPTS = 8;

type Job = { id: number; kind: string; payload: { key?: unknown }; attempts: number };

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const expected = Deno.env.get("OUTBOX_WORKER_SECRET") ?? "";
  if (!safeEqual(req.headers.get("x-outbox-secret") ?? "", expected)) {
    return json({ error: "unauthorized" }, 401);
  }

  const db = serviceClient();
  const { data, error } = await db.rpc("claim_outbox_jobs", { p_limit: BATCH });
  if (error) {
    console.error("claim_outbox_jobs failed", error.code);
    return json({ error: "database" }, 500);
  }
  const jobs = (data ?? []) as Job[];
  const result = { claimed: jobs.length, done: 0, retried: 0, failed: 0 };
  if (jobs.length === 0) return json(result);

  const r2 = r2FromEnv();
  const mediaBase = Deno.env.get("MEDIA_BASE_URL") ?? "";

  for (const job of jobs) {
    let ok = false;
    let message: string | null = null;
    try {
      if (job.kind !== "r2_delete_public") throw new Error(`Unknown job kind: ${job.kind}`);
      const key = job.payload?.key;
      if (!isPhotoKey(key)) throw new Error("Invalid key in payload");
      if (!r2) throw new Error("R2 secrets are not set");
      await deleteObject(r2, r2.publicBucket, key);
      await purgeCache(purgeUrls(key, mediaBase));
      ok = true;
    } catch (e) {
      message = e instanceof Error ? e.message.slice(0, 500) : "Unknown error";
    }

    const { error: finishError } = await db.rpc("finish_outbox_job", {
      p_id: job.id,
      p_ok: ok,
      p_error: message,
    });
    if (finishError) {
      console.error("finish_outbox_job failed", finishError.code);
      continue;
    }
    if (ok) result.done++;
    else if (job.attempts >= MAX_ATTEMPTS) result.failed++;
    else result.retried++;
  }

  return json(result);
});
