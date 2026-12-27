/**
 * Browser side of worker photos (spec 0011) and of the logo, favicon and
 * category icons (spec 0016), also used by support files (spec 0019): resize, upload with progress, and
 * links to private originals. Runs only in the browser. It holds no secrets:
 * the Edge Functions check the admin's Clerk token and sign every URL.
 */
import { ADMIN_TEXT } from "@/lib/constants";
import { fitWithin, MEDIA_UPLOAD } from "@/lib/media";

export type GetToken = () => Promise<string | null>;

const FUNCTIONS_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? `${process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, "")}/functions/v1`
  : null;

/** null: no backend, or signed out. */
export async function callFunction(name: string, body: unknown, getToken: GetToken): Promise<Response | null> {
  if (!FUNCTIONS_URL) return null;
  const token = await getToken();
  if (!token) return null;
  return fetch(`${FUNCTIONS_URL}/${name}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * Links to private photos by photo id. They work for 5 minutes and are never
 * stored. Empty when they cannot be read: the page then shows initials.
 */
export async function fetchPhotoLinks(photoIds: readonly string[], getToken: GetToken): Promise<Record<string, string>> {
  try {
    const res = await callFunction("media-view-url", { photoIds }, getToken);
    if (!res?.ok) return {};
    const { urls } = (await res.json()) as { urls?: Record<string, string> };
    return urls ?? {};
  } catch {
    return {};
  }
}

/**
 * Resize to WebP (longest side 1200 px, unless told otherwise; "image/png" for
 * the favicon, which not every browser shows as WebP). Drawing onto a canvas also drops EXIF
 * data, which can hold the GPS location of the photo. Throws when the file is
 * not a readable image.
 */
export async function toWebp(
  file: File,
  { maxSide = MEDIA_UPLOAD.maxSide, maxBytes = MEDIA_UPLOAD.maxBytes, type = "image/webp" }: {
    maxSide?: number;
    maxBytes?: number;
    type?: "image/webp" | "image/png";
  } = {},
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
    if (!blob || blob.type !== type || blob.size > maxBytes) throw new Error("webp failed");
    return blob;
  } finally {
    bitmap.close();
  }
}

/** PUT with progress. XMLHttpRequest, because fetch does not report upload progress. */
export function putFile(url: string, headers: Record<string, string>, blob: Blob, onProgress: (percent: number) => void) {
  return new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    // Exactly the signed headers; the browser adds Content-Length itself.
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.ontimeout = () => resolve(false);
    xhr.timeout = 120_000;
    xhr.send(blob);
  });
}

export type UploadTarget =
  | { purpose: "worker-photo"; workerId: string }
  | { purpose: "brand" }
  | { purpose: "category-icon"; categoryId: string };

/** Upload one prepared photo to the private bucket. The key still has to be saved. */
export function uploadPhoto(
  workerId: string,
  blob: Blob,
  getToken: GetToken,
  onProgress: (percent: number) => void,
) {
  return uploadImage({ purpose: "worker-photo", workerId }, blob, getToken, onProgress);
}

/** Upload one prepared image. The Edge Function picks the bucket and key by purpose. */
export async function uploadImage(
  target: UploadTarget,
  blob: Blob,
  getToken: GetToken,
  onProgress: (percent: number) => void,
): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  const t = ADMIN_TEXT;
  const fail = (message: string) => ({ ok: false as const, message });
  if (!FUNCTIONS_URL) return fail(t.photo.unavailable);
  try {
    const res = await callFunction("media-upload-url", { ...target, contentType: blob.type, size: blob.size }, getToken);
    if (!res || res.status === 401 || res.status === 403) return fail(t.errors.forbidden);
    if (res.status === 404) return fail(t.errors.notFound);
    if (res.status === 409) {
      const { error } = (await res.json()) as { error?: string };
      return fail(error === "too_many_photos" ? t.errors.tooManyPhotos : t.errors.photoNeedsConsent);
    }
    if (!res.ok) return fail(t.photo.uploadFailed);
    const upload = (await res.json()) as { uploadUrl: string; key: string; headers: Record<string, string> };
    const sent = await putFile(upload.uploadUrl, upload.headers, blob, onProgress);
    return sent ? { ok: true, key: upload.key } : fail(t.photo.uploadFailed);
  } catch {
    return fail(t.photo.uploadFailed);
  }
}
