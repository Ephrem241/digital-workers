"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import type { AdminFormState } from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";
import { checkPhotoSource, IMAGE_UPLOAD } from "@/lib/media";
import { toWebp, uploadImage, type UploadTarget } from "@/lib/photo-upload";
import { useSettingAction } from "./use-setting-action";

/** Resize a chosen image, upload it, then save its key. */
export function useImageUpload(
  target: UploadTarget,
  kind: keyof typeof IMAGE_UPLOAD.maxSide,
  save: (key: string) => Promise<AdminFormState>,
) {
  const { getToken } = useAuth();
  const { run, pending, error } = useSettingAction();
  const [percent, setPercent] = useState(0);

  function upload(file: File, onDone?: () => void) {
    setPercent(0);
    run(async () => {
      const check = checkPhotoSource(file);
      if (!check.ok) return { status: "error", message: ADMIN_TEXT.fieldErrors[check.error] };
      let blob: Blob;
      try {
        blob = await toWebp(file, {
          maxSide: IMAGE_UPLOAD.maxSide[kind],
          maxBytes: IMAGE_UPLOAD.maxBytes,
          // Not every browser shows a WebP tab icon.
          type: kind === "favicon" ? "image/png" : "image/webp",
        });
      } catch {
        return { status: "error", message: ADMIN_TEXT.fieldErrors.photoType };
      }
      const sent = await uploadImage(target, blob, getToken, setPercent);
      return sent.ok ? save(sent.key) : { status: "error", message: sent.message };
    }, onDone);
  }

  return { upload, percent: pending ? percent : null, error };
}
