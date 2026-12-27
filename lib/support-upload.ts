/**
 * Browser side of support files (spec 0019): prepare, upload with progress and
 * open. Runs only in the browser and holds no secrets: the support-files Edge
 * Function checks the caller and signs every address.
 */
import { SUPPORT_TEXT } from "@/lib/constants";
import { callFunction, putFile, toWebp, type GetToken } from "@/lib/photo-upload";
import { FILE_MAX_BYTES, FILE_MAX_SIDE, fileKind } from "@/lib/support";

const t = SUPPORT_TEXT.files.errors;

export type UploadResult = { ok: true; id: string; size: number } | { ok: false; message: string };

/** 100 means it arrived and is being checked. */
export async function uploadSupportFile(file: File, getToken: GetToken, onProgress: (percent: number) => void): Promise<UploadResult> {
  const fail = (message: string): UploadResult => ({ ok: false, message });
  const kind = fileKind(file);
  if (kind === "type" || kind === "size") return fail(t[kind]);
  let blob: Blob = file;
  if (kind === "image") {
    try {
      // Drawing it again also removes where the photo was taken.
      blob = await toWebp(file, { maxSide: FILE_MAX_SIDE, maxBytes: FILE_MAX_BYTES });
    } catch {
      return fail(t.type);
    }
  }
  try {
    const name = kind === "image" ? `${file.name.replace(/\.[^.]*$/, "") || "image"}.webp` : file.name;
    const start = await callFunction("support-files", { step: "start", name, contentType: blob.type, size: blob.size }, getToken);
    if (!start) return fail(t.unavailable);
    if (start.status === 429) return fail(t.limit);
    if (!start.ok) return fail(t.failed);
    const target = (await start.json()) as { id: string; uploadUrl: string; headers: Record<string, string> };
    if (!(await putFile(target.uploadUrl, target.headers, blob, onProgress))) return fail(t.failed);
    onProgress(100);
    const check = await callFunction("support-files", { step: "check", id: target.id }, getToken);
    if (check?.ok) return { ok: true, id: target.id, size: blob.size };
    return fail(check?.status === 422 ? t.type : t.failed);
  } catch {
    return fail(t.failed);
  }
}

/** Links by file id, for 5 minutes. Files the caller may not see are missing. */
export async function supportFileLinks(ids: readonly string[], getToken: GetToken): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  try {
    const res = await callFunction("support-files", { step: "open", ids: ids.slice(-50) }, getToken);
    if (!res?.ok) return {};
    return ((await res.json()) as { urls?: Record<string, string> }).urls ?? {};
  } catch {
    return {};
  }
}
