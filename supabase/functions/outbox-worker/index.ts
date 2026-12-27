/**
 * Outbox worker, run every minute by Supabase Cron (0010). Deploy with
 * verify_jwt = false; the `x-outbox-secret` header must equal the
 * OUTBOX_WORKER_SECRET secret (the same value is in Vault for the cron job).
 *
 * Job kinds:
 * - r2_delete_public: delete the object (404 counts as deleted), then purge
 *   its original and resized URLs from Cloudflare's cache (skipped while
 *   CLOUDFLARE_ZONE_ID is unset).
 * - r2_delete_private: delete a photo's original or a support file from the
 *   private bucket.
 * - r2_publish_photo: copy a main photo to the public bucket, then ask the
 *   database to use it. The database refuses (and queues the copy's delete)
 *   if the worker is no longer public (spec 0011).
 * - payment_check: ask the payment provider about an open payment and record
 *   the answer (spec 0014). Needs no R2.
 *
 * Every step is safe to repeat, so any failure retries the whole job; the
 * database backs off and marks it failed after 8 tries, shown to admins.
 */
import { json, serviceClient } from "../_shared/http.ts";
import { isPhotoKey, isPublicKey, purgeUrls, safeEqual } from "../_shared/media-rules.ts";
import { isSupportKey } from "../_shared/support-rules.ts";
import { checkPayment } from "../_shared/payments/process.ts";
import { findProvider } from "../_shared/payments/registry.ts";
import { copyObject, deleteObject, purgeCache, r2FromEnv } from "../_shared/r2.ts";

const BATCH = 10;
/** Same as private.outbox_jobs.max_attempts (0010). */
const MAX_ATTEMPTS = 8;

type Job = { id: number; kind: string; payload: { key?: string; source?: unknown; payment_id?: unknown }; attempts: number };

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
      if (job.kind === "payment_check") {
        await checkPayment(db, findProvider, { id: job.id, paymentId: job.payload?.payment_id });
      } else {
        const key = job.payload?.key;
        const allowed =
          job.kind === "r2_delete_public"
            ? isPublicKey(key)
            : isPhotoKey(key) || (job.kind === "r2_delete_private" && isSupportKey(key));
        if (!key || !allowed) throw new Error("Invalid key in payload");
        if (!r2) throw new Error("R2 secrets are not set");
        switch (job.kind) {
          case "r2_delete_public":
            await deleteObject(r2, r2.publicBucket, key);
            await purgeCache(purgeUrls(key, mediaBase));
            break;
          case "r2_delete_private":
            await deleteObject(r2, r2.privateBucket, key);
            break;
          case "r2_publish_photo": {
            const source = job.payload?.source;
            if (!isPhotoKey(source)) throw new Error("Invalid source in payload");
            await copyObject(r2, { bucket: r2.privateBucket, key: source }, { bucket: r2.publicBucket, key });
            const { error: publishError } = await db.rpc("finish_photo_publish", { p_key: key });
            if (publishError) throw new Error(`finish_photo_publish failed: ${publishError.code}`);
            break;
          }
          default:
            throw new Error(`Unknown job kind: ${job.kind}`);
        }
      }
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
