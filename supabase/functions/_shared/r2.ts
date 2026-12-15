/**
 * Cloudflare R2 (S3 API) and cache purge for the Edge Functions, signed with
 * aws4fetch (no AWS SDK). Secrets come only from Edge Function secrets.
 */
import { AwsClient, AwsV4Signer } from "npm:aws4fetch@1.0.20";
import { chunk, encodeKey, PURGE_BATCH } from "./media-rules.ts";

export type R2 = {
  client: AwsClient;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBucket: string;
};

/** null when any R2 secret is missing. */
export function r2FromEnv(): R2 | null {
  const accountId = Deno.env.get("R2_ACCOUNT_ID");
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
  const publicBucket = Deno.env.get("R2_PUBLIC_BUCKET");
  if (!accountId || !accessKeyId || !secretAccessKey || !publicBucket) return null;
  return {
    client: new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" }),
    // Presigned URLs work only on the S3 API host, never on a custom domain.
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    accessKeyId,
    secretAccessKey,
    publicBucket,
  };
}

function objectUrl(r2: R2, bucket: string, key: string): string {
  return `${r2.endpoint}/${bucket}/${encodeKey(key)}`;
}

/**
 * A presigned PUT URL. Content-Type, Content-Length and Cache-Control are
 * signed (allHeaders), so the browser must send exactly these values and a
 * file of exactly `size` bytes, or R2 answers 403 SignatureDoesNotMatch.
 */
export async function presignPut(
  r2: R2,
  bucket: string,
  key: string,
  opts: { contentType: string; size: number; cacheControl: string; expiresIn: number },
): Promise<string> {
  const signer = new AwsV4Signer({
    method: "PUT",
    url: `${objectUrl(r2, bucket, key)}?X-Amz-Expires=${opts.expiresIn}`,
    headers: {
      "Content-Type": opts.contentType,
      "Content-Length": String(opts.size),
      "Cache-Control": opts.cacheControl,
    },
    accessKeyId: r2.accessKeyId,
    secretAccessKey: r2.secretAccessKey,
    service: "s3",
    region: "auto",
    signQuery: true,
    allHeaders: true,
  });
  const signed = await signer.sign();
  return signed.url.toString();
}

/** Delete an object. A missing object (404) counts as deleted. */
export async function deleteObject(r2: R2, bucket: string, key: string): Promise<void> {
  const res = await r2.client.fetch(objectUrl(r2, bucket, key), { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    throw new Error(`R2 delete failed: ${res.status}`);
  }
  await res.body?.cancel();
}

/**
 * Purge URLs from Cloudflare's cache by exact address. Returns false (and
 * does nothing) while CLOUDFLARE_ZONE_ID is unset, for example before the
 * media domain exists; the r2.dev URL has no cache to purge.
 */
export async function purgeCache(urls: string[]): Promise<boolean> {
  const zone = Deno.env.get("CLOUDFLARE_ZONE_ID");
  const token = Deno.env.get("CLOUDFLARE_CACHE_PURGE_TOKEN");
  if (!zone || urls.length === 0) return false;
  if (!token) throw new Error("CLOUDFLARE_CACHE_PURGE_TOKEN is not set");
  for (const files of chunk(urls, PURGE_BATCH)) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ files }),
    });
    const body = await res.json().catch(() => null) as { success?: boolean } | null;
    if (!res.ok || body?.success !== true) throw new Error(`Cache purge failed: ${res.status}`);
  }
  return true;
}
