/**
 * Pure upload and cache purge rules for the media Edge Functions. No Deno or
 * npm imports, so Node's test runner checks it too (media-rules.test.ts).
 * The website's lib/media.ts holds the same widths and URL shape; a test
 * there keeps the two in step.
 */

/** File types the admin uploader may send, and the extension each is stored under. */
export const UPLOAD_TYPES: Readonly<Record<string, string>> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};
/** Largest upload the URL is signed for (spec 0004). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Largest logo, favicon or category icon (spec 0016). */
export const MAX_IMAGE_BYTES = 1024 * 1024;
/** How long an upload URL works, in seconds (at most 5 minutes). */
export const UPLOAD_URL_SECONDS = 300;
/** How long a link to a private photo works, in seconds (at most 5 minutes). */
export const VIEW_URL_SECONDS = 300;
/** Most photos one request may ask links for; the database has the same limit. */
export const MAX_VIEW_IDS = 100;
/** Photos per worker; the database has the same limit (DW011). */
export const MAX_WORKER_PHOTOS = 5;
/** Safe because a key is never reused: a new photo always gets a new key. */
export const PHOTO_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** next.config.ts deviceSizes + imageSizes, and the site's one quality. */
export const PURGE_WIDTHS = [96, 256, 384, 640, 828, 1200] as const;
export const PURGE_QUALITY = 75;
/** Cloudflare accepts at most 30 URLs per purge call on non Enterprise plans. */
export const PURGE_BATCH = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What an upload is for. A worker photo goes to the private bucket; the
 * platform's own images and category icons are public by nature, so they go
 * straight to the public one.
 */
export type UploadTarget =
  | { purpose: "worker-photo"; workerId: string }
  | { purpose: "brand" }
  | { purpose: "category-icon"; categoryId: string };
export type UploadRequest = UploadTarget & { contentType: string; size: number };

/** Check the JSON body of an upload URL request. */
export function readUploadRequest(body: unknown):
  | { ok: true; value: UploadRequest }
  | { ok: false; status: 400 | 422; error: string } {
  if (!body || typeof body !== "object") return { ok: false, status: 400, error: "bad_request" };
  // No purpose means a worker photo, as before spec 0016.
  const { purpose = "worker-photo", workerId, categoryId, contentType, size } = body as Record<string, unknown>;
  let target: UploadTarget;
  if (purpose === "worker-photo") {
    if (typeof workerId !== "string" || !UUID.test(workerId)) return { ok: false, status: 400, error: "bad_worker" };
    target = { purpose, workerId: workerId.toLowerCase() };
  } else if (purpose === "category-icon") {
    if (typeof categoryId !== "string" || !UUID.test(categoryId)) return { ok: false, status: 400, error: "bad_category" };
    target = { purpose, categoryId: categoryId.toLowerCase() };
  } else if (purpose === "brand") {
    target = { purpose };
  } else {
    return { ok: false, status: 400, error: "bad_purpose" };
  }
  const maxBytes = purpose === "worker-photo" ? MAX_UPLOAD_BYTES : MAX_IMAGE_BYTES;
  if (typeof contentType !== "string" || !(contentType in UPLOAD_TYPES)) {
    return { ok: false, status: 422, error: "bad_type" };
  }
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0 || size > maxBytes) {
    return { ok: false, status: 422, error: "bad_size" };
  }
  return { ok: true, value: { ...target, contentType, size } };
}

/** Check the JSON body of a view URL request: 1 to 100 photo ids, duplicates dropped. */
export function readViewRequest(body: unknown): string[] | null {
  const ids = body && typeof body === "object" ? (body as { photoIds?: unknown }).photoIds : null;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_VIEW_IDS) return null;
  if (!ids.every((id): id is string => typeof id === "string" && UUID.test(id))) return null;
  return [...new Set(ids.map((id) => id.toLowerCase()))];
}

/** The object key for a new upload, made by the server (the client never picks it). */
export function newUploadKey(target: UploadTarget, contentType: string, uuid: string): string {
  if (target.purpose === "worker-photo") return newPhotoKey(target.workerId, contentType, uuid);
  const ext = UPLOAD_TYPES[contentType];
  const name = uuid.replace(/-/g, "").toLowerCase();
  if (!ext || !/^[0-9a-f]{32}$/.test(name)) throw new Error("invalid key parts");
  if (target.purpose === "brand") return `brand/${name}.${ext}`;
  if (!UUID.test(target.categoryId)) throw new Error("invalid key parts");
  return `categories/${target.categoryId.toLowerCase()}/${name}.${ext}`;
}

export function newPhotoKey(workerId: string, contentType: string, uuid: string): string {
  const ext = UPLOAD_TYPES[contentType];
  const name = uuid.replace(/-/g, "").toLowerCase();
  if (!ext || !UUID.test(workerId) || !/^[0-9a-f]{32}$/.test(name)) throw new Error("invalid key parts");
  return `workers/${workerId.toLowerCase()}/${name}.${ext}`;
}

/** Same rule as the `workers_photo_key_format` check in the database. */
export function isPhotoKey(key: unknown): key is string {
  return typeof key === "string" && /^workers\/[0-9a-f-]{36}\/[0-9a-f]{32}\.(webp|jpg|png)$/.test(key);
}

/** Any key that may be in the public bucket: photos, brand images and category icons. */
export function isPublicKey(key: unknown): key is string {
  if (isPhotoKey(key)) return true;
  return typeof key === "string" && /^(brand|categories\/[0-9a-f-]{36})\/[0-9a-f]{32}\.(webp|jpg|png)$/.test(key);
}

export function encodeKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

/** Every cached URL of a photo: the original and each resized width. */
export function purgeUrls(key: string, baseUrl: string): string[] {
  const base = baseUrl.trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+$/.test(base)) return [];
  const path = encodeKey(key);
  return [
    `${base}/${path}`,
    ...PURGE_WIDTHS.map(
      (w) => `${base}/cdn-cgi/image/width=${w},quality=${PURGE_QUALITY},format=auto,fit=scale-down,onerror=redirect/${path}`,
    ),
  ];
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** The request's Origin if it is one of the site's origins (comma separated), else null. */
export function allowedOrigin(origin: string | null, siteOrigins: string | undefined): string | null {
  if (!origin) return null;
  const allowed = (siteOrigins ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

/** Constant time comparison for the outbox worker's shared secret. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
