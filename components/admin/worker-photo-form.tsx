"use client";

import Image from "next/image";
import { useActionState } from "react";
import { ImageOff } from "lucide-react";
import { Card } from "@/components/ui/card";
import { fieldClasses } from "@/components/ui/input";
import { PHOTO_LIMITS } from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";
import { removeWorkerPhoto, uploadWorkerPhoto } from "@/lib/services/admin-actions";
import { cn } from "@/lib/utils";
import { FormMessage, initialAdminState, SubmitButton, useFocusFirstError } from "./form-bits";

/** Upload or remove a worker's photo. Upload only with the worker's consent. */
export function WorkerPhotoForm({
  workerId,
  workerName,
  photoUrl,
}: {
  workerId: string;
  workerName: string;
  photoUrl: string | null;
}) {
  const [uploadState, upload, uploading] = useActionState(uploadWorkerPhoto, initialAdminState);
  const [removeState, remove, removing] = useActionState(removeWorkerPhoto, initialAdminState);
  const formRef = useFocusFirstError(uploadState);
  const t = ADMIN_TEXT.photo;
  const error = uploadState.fieldErrors?.photo;

  return (
    <Card className="flex flex-col gap-5" role="region" aria-labelledby="photo-title">
      <div className="flex flex-col gap-1">
        <h2 id="photo-title" className="text-h4">
          {t.title}
        </h2>
        <p className="text-small text-muted">{t.text}</p>
      </div>

      <div className="flex items-center gap-4">
        {photoUrl ? (
          <Image
            src={photoUrl}
            alt={t.alt(workerName)}
            width={96}
            height={96}
            // Admin preview only; avoids configuring the storage host for the optimizer.
            unoptimized
            className="size-24 shrink-0 rounded-card border border-border object-cover"
          />
        ) : (
          <div className="flex size-24 shrink-0 flex-col items-center justify-center gap-1 rounded-card border border-dashed border-border bg-surface-muted text-center text-caption text-muted">
            <ImageOff aria-hidden="true" className="size-5" />
            {t.none}
          </div>
        )}
        {photoUrl && (
          <form action={remove}>
            <input type="hidden" name="workerId" value={workerId} />
            <SubmitButton pending={removing} pendingLabel={ADMIN_TEXT.form.pending} variant="ghost" size="sm">
              {t.remove}
            </SubmitButton>
          </form>
        )}
      </div>
      <FormMessage state={removeState} />

      <form ref={formRef} action={upload} className="flex flex-col gap-4">
        <input type="hidden" name="workerId" value={workerId} />
        <FormMessage state={uploadState} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="photo" className="text-small font-medium text-text">
            {t.label}
          </label>
          <input
            id="photo"
            name="photo"
            type="file"
            required
            accept={Object.keys(PHOTO_LIMITS.types).join(",")}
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
        <SubmitButton pending={uploading} pendingLabel={t.pending} variant="outline" className="self-start">
          {t.upload}
        </SubmitButton>
      </form>
    </Card>
  );
}
