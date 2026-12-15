"use client";

import Image from "next/image";
import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { useAuth } from "@clerk/nextjs";
import { ImageOff } from "lucide-react";
import { Card } from "@/components/ui/card";
import { fieldClasses } from "@/components/ui/input";
import type { AdminFormState } from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";
import { checkPhotoSource, fitWithin, MEDIA_UPLOAD } from "@/lib/media";
import { removeWorkerPhoto, saveWorkerPhoto } from "@/lib/services/admin-actions";
import { cn } from "@/lib/utils";
import { FormMessage, initialAdminState, SubmitButton } from "./form-bits";

type UploadUrl = { uploadUrl: string; key: string; headers: Record<string, string> };

/**
 * Resize to WebP in the browser (longest side 1200 px). Drawing onto a canvas
 * also drops EXIF data, which can hold the GPS location of the photo.
 */
async function toWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
    if (!blob || blob.type !== "image/webp") throw new Error("webp unsupported");
    return blob;
  } finally {
    bitmap.close();
  }
}

const UPLOAD_ENDPOINT = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? `${process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/media-upload-url`
  : null;
const MEDIA_READY = Boolean(process.env.NEXT_PUBLIC_MEDIA_BASE_URL);

/**
 * Upload or remove a worker's photo. Upload only with the worker's consent.
 * Steps (spec 0004): resize in the browser, ask the media-upload-url Edge
 * Function for a 5 minute upload URL (admin checked there), PUT straight to
 * R2, then save the key (checked again by the database).
 */
export function WorkerPhotoForm({
  workerId,
  workerName,
  photoKey,
  isListed,
}: {
  workerId: string;
  workerName: string;
  photoKey: string | null;
  isListed: boolean;
}) {
  const { getToken } = useAuth();
  const [uploadState, setUploadState] = useState<AdminFormState>(initialAdminState);
  const [step, setStep] = useState<"idle" | "preparing" | "uploading">("idle");
  const [saving, startSaving] = useTransition();
  const [removeState, remove, removing] = useActionState(removeWorkerPhoto, initialAdminState);
  const inputRef = useRef<HTMLInputElement>(null);
  const t = ADMIN_TEXT.photo;
  const error = uploadState.fieldErrors?.photo;
  const busy = step !== "idle" || saving;

  function fail(message: string, field?: string) {
    setStep("idle");
    setUploadState({ status: "error", message, fieldErrors: field ? { photo: field } : undefined });
    if (field) inputRef.current?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = inputRef.current?.files?.[0] ?? null;
    const check = checkPhotoSource(file);
    if (!check.ok) return fail(ADMIN_TEXT.errors.fixFields, ADMIN_TEXT.fieldErrors[check.error]);
    if (!UPLOAD_ENDPOINT) return fail(t.unavailable);

    setUploadState(initialAdminState);
    setStep("preparing");
    let blob: Blob;
    try {
      blob = await toWebp(file as File);
    } catch {
      return fail(ADMIN_TEXT.errors.fixFields, ADMIN_TEXT.fieldErrors.photoType);
    }
    if (blob.size > MEDIA_UPLOAD.maxBytes) return fail(ADMIN_TEXT.errors.fixFields, ADMIN_TEXT.fieldErrors.photoSize);

    setStep("uploading");
    let upload: UploadUrl;
    try {
      const token = await getToken();
      if (!token) return fail(ADMIN_TEXT.errors.forbidden);
      const res = await fetch(UPLOAD_ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ workerId, contentType: "image/webp", size: blob.size }),
      });
      if (res.status === 403 || res.status === 401) return fail(ADMIN_TEXT.errors.forbidden);
      if (res.status === 404) return fail(ADMIN_TEXT.errors.notFound);
      if (res.status === 409) return fail(ADMIN_TEXT.errors.workerHidden);
      if (!res.ok) return fail(t.uploadFailed);
      upload = (await res.json()) as UploadUrl;

      // Exactly the signed headers; the browser adds Content-Length itself.
      const put = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: blob });
      if (!put.ok) return fail(t.uploadFailed);
    } catch {
      return fail(t.uploadFailed);
    }

    setStep("idle");
    startSaving(async () => {
      const state = await saveWorkerPhoto(workerId, upload.key);
      setUploadState(state);
      if (state.status === "success" && inputRef.current) inputRef.current.value = "";
    });
  }

  const pendingLabel = step === "preparing" ? t.preparing : t.pending;

  return (
    <Card className="flex flex-col gap-5" role="region" aria-labelledby="photo-title">
      <div className="flex flex-col gap-1">
        <h2 id="photo-title" className="text-h4">
          {t.title}
        </h2>
        <p className="text-small text-muted">{t.text}</p>
      </div>

      <div className="flex items-center gap-4">
        {photoKey && MEDIA_READY ? (
          <Image
            src={photoKey}
            alt={t.alt(workerName)}
            width={96}
            height={96}
            sizes="96px"
            className="size-24 shrink-0 rounded-card border border-border object-cover"
          />
        ) : (
          <div className="flex size-24 shrink-0 flex-col items-center justify-center gap-1 rounded-card border border-dashed border-border bg-surface-muted text-center text-caption text-muted">
            <ImageOff aria-hidden="true" className="size-5" />
            {t.none}
          </div>
        )}
        {photoKey && (
          <form action={remove}>
            <input type="hidden" name="workerId" value={workerId} />
            <SubmitButton pending={removing} pendingLabel={ADMIN_TEXT.form.pending} variant="ghost" size="sm">
              {t.remove}
            </SubmitButton>
          </form>
        )}
      </div>
      <FormMessage state={removeState} />

      {isListed ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <FormMessage state={uploadState} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="photo" className="text-small font-medium text-text">
              {t.label}
            </label>
            <input
              ref={inputRef}
              id="photo"
              name="photo"
              type="file"
              required
              accept={MEDIA_UPLOAD.types.join(",")}
              disabled={busy}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "photo-error" : undefined}
              className={cn(
                fieldClasses,
                "h-auto cursor-pointer py-2.5 text-small file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-navy-50 file:px-3 file:py-1.5 file:font-semibold file:text-navy",
              )}
            />
            {error && (
              <p id="photo-error" className="text-small font-medium text-error">
                {error}
              </p>
            )}
          </div>
          <SubmitButton pending={busy} pendingLabel={pendingLabel} variant="outline" className="self-start">
            {t.upload}
          </SubmitButton>
        </form>
      ) : (
        <p className="text-small text-muted">{t.hiddenNote}</p>
      )}
    </Card>
  );
}
