/**
 * Worker photo URLs and upload rules. Pure: no secrets, no Supabase or
 * Next.js imports, so it can be unit-tested and used in the browser.
 *
 * The database stores only the R2 object key (`workers.photo_key`), never a
 * URL, so the media domain can change without a data migration (spec 0004).
 */

/** The widths next.config.ts allows (deviceSizes + imageSizes). Each one is a
 * billed unique Cloudflare transformation, and the outbox purges exactly
 * these URLs when a photo is deleted. Change both lists together. */
export const MEDIA_WIDTHS = [96, 256, 384, 640, 828, 1200] as const;
/** The only quality the site asks for; also purged by the outbox. */
export const MEDIA_QUALITY = 75;

/** What the admin uploader accepts and sends (checked again by the Edge Function). */
export const MEDIA_UPLOAD = {
  /** Largest file the upload URL is signed for. */
  maxBytes: 5 * 1024 * 1024,
  /** Largest original the browser will try to resize (phones take big photos). */
  maxSourceBytes: 25 * 1024 * 1024,
  /** Longest side after resizing in the browser. */
  maxSide: 1200,
  types: ["image/jpeg", "image/png", "image/webp"] as const,
} as const;

/** Logo, favicon and category icons: small, and public from the start (spec 0016). */
export const IMAGE_UPLOAD = {
  maxBytes: 1024 * 1024,
  /** Longest side after resizing in the browser. */
  maxSide: { logo: 640, logo_dark: 640, favicon: 96, category_icon: 256 },
} as const;

export type MediaConfig = {
  /** Public media origin, for example https://media.example.com (no trailing slash). */
  baseUrl: string | undefined;
  /** "on" once Cloudflare image transformations are enabled for the zone. */
  resize: string | undefined;
};

/** Same rule as the `workers_photo_key_format` check in the database. */
const WORKER_PHOTO_KEY = /^workers\/([0-9a-f-]{36})\/[0-9a-f]{32}\.(webp|jpg|png)$/;

/** Is `key` a photo key that belongs to this worker? */
export function isWorkerPhotoKey(workerId: string, key: unknown): key is string {
  if (typeof key !== "string") return false;
  const m = WORKER_PHOTO_KEY.exec(key);
  return m !== null && m[1] === workerId.toLowerCase();
}

/** Logo and favicon keys, as in the `platform_settings` checks. */
export function isBrandKey(key: unknown): key is string {
  return typeof key === "string" && /^brand\/[0-9a-f]{32}\.(webp|jpg|png)$/.test(key);
}

/** Is `key` an icon that belongs to this category? Same rule as `categories_icon_key_format`. */
export function isCategoryIconKey(categoryId: string, key: unknown): key is string {
  if (typeof key !== "string") return false;
  const m = /^categories\/([0-9a-f-]{36})\/[0-9a-f]{32}\.(webp|jpg|png)$/.exec(key);
  return m !== null && m[1] === categoryId.toLowerCase();
}

function trimBase(baseUrl: string | undefined): string | null {
  const base = (baseUrl ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^/\s]+$/.test(base) ? base : null;
}

function encodeKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

/** Full public URL of an object key, without resizing. null when not configured. */
export function mediaUrl(key: string | null | undefined, config: MediaConfig): string | null {
  if (!key) return null;
  const base = trimBase(config.baseUrl);
  return base ? `${base}/${encodeKey(key)}` : null;
}

/**
 * The URL next/image should load for `src` at `width`:
 * - a local path (starts with "/") is served as is; `?w=` only tells
 *   next/image the loader honours width (the file is the same),
 * - an object key with resizing on goes through Cloudflare's resizing URL,
 * - an object key with resizing off is the original file.
 */
export function mediaLoaderUrl(
  { src, width, quality }: { src: string; width: number; quality?: number },
  config: MediaConfig,
): string {
  if (src.startsWith("/")) return `${src}${src.includes("?") ? "&" : "?"}w=${width}`;
  const base = trimBase(config.baseUrl);
  if (!base) return src;
  const key = encodeKey(src.replace(/^\/+/, ""));
  if (config.resize !== "on") return `${base}/${key}`;
  const options = `width=${width},quality=${quality ?? MEDIA_QUALITY},format=auto,fit=scale-down,onerror=redirect`;
  return `${base}/cdn-cgi/image/${options}/${key}`;
}

/**
 * Every cached URL of a photo, for the cache purge after it is deleted: the
 * original plus each fixed width at the site's quality. Mirrors the
 * outbox-worker Edge Function (supabase/functions/_shared/r2.ts).
 */
export function mediaPurgeUrls(key: string, baseUrl: string): string[] {
  const base = trimBase(baseUrl);
  if (!base) return [];
  return [
    `${base}/${encodeKey(key)}`,
    ...MEDIA_WIDTHS.map((width) => mediaLoaderUrl({ src: key, width }, { baseUrl: base, resize: "on" })),
  ];
}

/** Check a picked file before resizing it in the browser. */
export function checkPhotoSource(file: { type: string; size: number } | null):
  | { ok: true }
  | { ok: false; error: "required" | "photoType" | "photoSize" } {
  if (!file || file.size === 0) return { ok: false, error: "required" };
  if (!(MEDIA_UPLOAD.types as readonly string[]).includes(file.type)) return { ok: false, error: "photoType" };
  if (file.size > MEDIA_UPLOAD.maxSourceBytes) return { ok: false, error: "photoSize" };
  return { ok: true };
}

/** Size to draw a photo at so its longest side is at most `maxSide`. */
export function fitWithin(width: number, height: number, maxSide: number = MEDIA_UPLOAD.maxSide) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
