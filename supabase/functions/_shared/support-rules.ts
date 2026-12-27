/**
 * Pure rules for the files of support messages (spec 0019). No Deno or npm
 * imports, so Node's test runner checks it too. The database checks type,
 * size and count again (migration 0024).
 */
import { UPLOAD_TYPES } from "./media-rules.ts";

/** What may be attached, and the extension each is stored under. */
export const SUPPORT_TYPES: Readonly<Record<string, string>> = { ...UPLOAD_TYPES, "application/pdf": "pdf" };
export const MAX_SUPPORT_BYTES = 5 * 1024 * 1024;
/** Most files one request may ask links for; the database has the same limit. */
export const MAX_OPEN_IDS = 50;
/** How many first bytes `isWhatItClaims` needs. */
export const START_BYTES = 12;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type SupportFileRequest =
  | { step: "start"; name: string; contentType: string; size: number }
  | { step: "check"; id: string }
  | { step: "open"; ids: string[] };

export function readSupportRequest(body: unknown):
  | { ok: true; value: SupportFileRequest }
  | { ok: false; status: 400 | 422; error: string } {
  const bad = (status: 400 | 422, error: string) => ({ ok: false as const, status, error });
  if (!body || typeof body !== "object") return bad(400, "bad_request");
  const { step, name, contentType, size, id, ids } = body as Record<string, unknown>;
  switch (step) {
    case "start":
      if (typeof name !== "string") return bad(400, "bad_request");
      if (typeof contentType !== "string" || !Object.hasOwn(SUPPORT_TYPES, contentType)) return bad(422, "bad_type");
      if (typeof size !== "number" || !Number.isSafeInteger(size) || size <= 0 || size > MAX_SUPPORT_BYTES) {
        return bad(422, "bad_size");
      }
      return { ok: true, value: { step, name: name.slice(0, 300), contentType, size } };
    case "check":
      if (typeof id !== "string" || !UUID.test(id)) return bad(400, "bad_request");
      return { ok: true, value: { step, id: id.toLowerCase() } };
    case "open":
      if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_OPEN_IDS) return bad(400, "bad_request");
      if (!ids.every((v): v is string => typeof v === "string" && UUID.test(v))) return bad(400, "bad_request");
      return { ok: true, value: { step, ids: [...new Set(ids.map((v) => v.toLowerCase()))] } };
    default:
      return bad(400, "bad_request");
  }
}

/** Do the first bytes belong to the type the sender named? */
export function isWhatItClaims(bytes: Uint8Array, contentType: string): boolean {
  const has = (at: number, ...expected: number[]) => expected.every((b, i) => bytes[at + i] === b);
  const says = (at: number, text: string) => has(at, ...[...text].map((c) => c.charCodeAt(0)));
  switch (contentType) {
    case "image/jpeg":
      return has(0, 0xff, 0xd8, 0xff);
    case "image/png":
      return has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/webp":
      return says(0, "RIFF") && says(8, "WEBP");
    case "application/pdf":
      return says(0, "%PDF-");
    default:
      return false;
  }
}

/** Same rule as the checks on private.support_attachments. */
export function isSupportKey(key: unknown): key is string {
  return typeof key === "string" && /^support(-uploads)?\/[0-9a-f-]{36}\/[0-9a-f]{32}\.(webp|jpg|png|pdf)$/.test(key);
}

/**
 * Headers of the checked copy. The type is the one that was checked, and a
 * PDF is only ever downloaded, never opened on the storage address.
 */
export function storedHeaders(contentType: string, fileName: string): Record<string, string> {
  const name = encodeURIComponent(fileName).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return {
    "Content-Type": contentType,
    "Cache-Control": "private, no-store",
    "Content-Disposition": `${contentType === "application/pdf" ? "attachment" : "inline"}; filename*=UTF-8''${name}`,
  };
}
