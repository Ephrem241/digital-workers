"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { WORKER_LIMITS } from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";
import { checkPhotoSource } from "@/lib/media";
import { toWebp, uploadPhoto } from "@/lib/photo-upload";
import { addWorkerPhoto } from "@/lib/services/admin-actions";

const t = ADMIN_TEXT.photo;

/** A picked photo that is not saved yet, already resized. The first one is the main one. */
export type NewPhoto = {
  key: string;
  /** Object URL for the preview. */
  url: string;
  blob: Blob;
  /** Upload progress, or null while nothing is being sent. */
  percent: number | null;
  error: string | null;
};

const makeKey = () => crypto.randomUUID();

/** Photos picked in the browser: check, resize, preview and upload. */
export function useNewPhotos() {
  const { getToken } = useAuth();
  const [photos, setPhotos] = useState<readonly NewPhoto[]>([]);
  const [preparing, setPreparing] = useState(false);
  /** What was wrong with the last files picked. */
  const [problem, setProblem] = useState<string | null>(null);

  const patch = (key: string, change: Partial<NewPhoto>) =>
    setPhotos((old) => old.map((p) => (p.key === key ? { ...p, ...change } : p)));

  function remove(key: string) {
    const photo = photos.find((p) => p.key === key);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhotos((old) => old.filter((p) => p.key !== key));
    setProblem(null);
  }

  function makeMain(key: string) {
    setPhotos((old) => [...old.filter((p) => p.key === key), ...old.filter((p) => p.key !== key)]);
  }

  /** Resize the files, as many as fit beside the `used` photos. Returns those that can be uploaded. */
  async function add(files: readonly File[], used: number): Promise<NewPhoto[]> {
    const room = Math.max(0, WORKER_LIMITS.photosMax - used);
    let issue: string | null = files.length > room ? t.tooMany : null;
    const added: NewPhoto[] = [];
    setPreparing(true);
    for (const file of files.slice(0, room)) {
      const check = checkPhotoSource(file);
      if (!check.ok) {
        issue = ADMIN_TEXT.fieldErrors[check.error];
        continue;
      }
      try {
        const blob = await toWebp(file);
        added.push({ key: makeKey(), url: URL.createObjectURL(blob), blob, percent: null, error: null });
      } catch {
        issue = ADMIN_TEXT.fieldErrors.photoType;
      }
    }
    setPreparing(false);
    setProblem(issue);
    setPhotos((old) => [...old, ...added]);
    return added;
  }

  /**
   * Upload in order and drop each photo once it is saved. Stops at the first
   * failure, because the first photo saved becomes the main one. Returns how
   * many are still not saved.
   */
  async function upload(workerId: string, list: readonly NewPhoto[]): Promise<number> {
    for (const photo of list) patch(photo.key, { error: null });
    for (const [i, photo] of list.entries()) {
      patch(photo.key, { percent: 0 });
      const sent = await uploadPhoto(workerId, photo.blob, getToken, (percent) => patch(photo.key, { percent }));
      let error = sent.ok ? null : sent.message;
      if (sent.ok) {
        try {
          const saved = await addWorkerPhoto(workerId, sent.key);
          if (saved.status !== "success") error = saved.message ?? t.uploadFailed;
        } catch {
          error = t.uploadFailed;
        }
      }
      if (error) {
        const left = list.slice(i);
        for (const p of left) patch(p.key, { percent: null, error });
        return left.length;
      }
      URL.revokeObjectURL(photo.url);
      setPhotos((old) => old.filter((p) => p.key !== photo.key));
    }
    return 0;
  }

  return { photos, preparing, problem, add, remove, makeMain, upload };
}
