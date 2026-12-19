"use client";

import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { Check, CircleCheck, CloudUpload, X } from "lucide-react";
import { ADMIN_TEXT } from "@/lib/constants";
import { MEDIA_UPLOAD } from "@/lib/media";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.photo;

/** The dashed box: press it to choose files, or drop files on it. */
export function PhotoDrop({
  onFiles,
  disabled,
  busy,
  describedBy,
}: {
  onFiles: (files: File[]) => void;
  disabled: boolean;
  /** Photos are being resized. */
  busy: boolean;
  describedBy?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const off = disabled || busy;

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    if (!off && event.dataTransfer.files.length > 0) onFiles([...event.dataTransfer.files]);
  }

  return (
    <div
      onDragOver={(event) => {
        // Without this the browser would open the dropped file instead.
        event.preventDefault();
        if (!off) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <button
        type="button"
        disabled={off}
        aria-describedby={describedBy}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "flex min-h-44 w-full flex-col items-center justify-center gap-1 rounded-control border-[1.5px] border-dashed px-3 py-4 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60",
          over ? "border-green bg-green-50" : "border-subtle bg-admin-background enabled:hover:border-green",
        )}
      >
        <CloudUpload aria-hidden="true" strokeWidth={1.75} className="size-12 text-navy" />
        <span className="text-body font-bold text-navy">{busy ? t.preparing : t.upload}</span>
        <span className="text-small text-text">{t.dropHint}</span>
        <span className="mt-1.5 text-caption text-text">{t.limits}</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={MEDIA_UPLOAD.types.join(",")}
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // So that picking the same file again still counts as a change.
          event.target.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
    </div>
  );
}

/** One photo with its state under it, "Make main" and a remove button. */
export function PhotoTile({
  n,
  isMain,
  children,
  percent = null,
  error = null,
  disabled = false,
  onMain,
  onRemove,
  onRetry,
}: {
  n: number;
  isMain: boolean;
  /** The picture, filling its box. */
  children: ReactNode;
  percent?: number | null;
  error?: string | null;
  disabled?: boolean;
  onMain?: () => void;
  onRemove?: () => void;
  onRetry?: () => void;
}) {
  const sending = percent !== null;
  const small = "relative text-caption font-semibold before:absolute before:-inset-x-1 before:-inset-y-3.5 before:content-['']";
  return (
    <li className="flex w-28 flex-col items-center gap-2">
      <div
        className={cn(
          "relative size-28 rounded-control",
          isMain && "ring-2 ring-green ring-offset-2 ring-offset-surface",
        )}
      >
        {children}
        {isMain && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -left-1.5 inline-flex size-7 items-center justify-center rounded-full bg-green text-white"
          >
            <Check strokeWidth={3} className="size-4" />
          </span>
        )}
        {onRemove && !sending && (
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label={t.remove(n)}
            className="absolute top-1 right-1 inline-flex size-7 items-center justify-center rounded-full bg-surface text-navy shadow-card before:absolute before:-inset-2 before:content-[''] hover:text-error disabled:opacity-60"
          >
            <X aria-hidden="true" strokeWidth={2.5} className="size-4" />
          </button>
        )}
        {sending && (
          <span
            role="progressbar"
            aria-label={t.newAlt(n)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="absolute inset-x-2 bottom-2 h-2 overflow-hidden rounded-full bg-surface"
          >
            <span className="block h-full rounded-full bg-green" style={{ width: `${percent}%` }} />
          </span>
        )}
      </div>
      {sending ? (
        <span className="text-caption text-text">{percent < 100 ? t.uploading(percent) : t.saving}</span>
      ) : error ? (
        <span className="flex flex-col items-center gap-1">
          <span className="text-caption font-semibold text-error">{t.failed}</span>
          {onRetry && (
            <button type="button" onClick={onRetry} disabled={disabled} aria-label={t.retryOf(n)} className={cn(small, "text-green-700 underline")}>
              {t.retry}
            </button>
          )}
        </span>
      ) : isMain ? (
        <span className="text-caption font-semibold text-navy">{t.main}</span>
      ) : (
        onMain && (
          <button
            type="button"
            onClick={onMain}
            disabled={disabled}
            aria-label={t.makeMainOf(n)}
            className={cn(small, "text-green-700 hover:underline disabled:opacity-60")}
          >
            {t.makeMain}
          </button>
        )
      )}
    </li>
  );
}

/** The green "3 photos added" bar. */
export function PhotoCount({ n }: { n: number }) {
  return (
    <p role="status" className={cn(n > 0 && "flex items-center justify-center gap-2 rounded-control bg-green-50 px-3 py-2 text-small text-green-700")}>
      {n > 0 && (
        <>
          <CircleCheck aria-hidden="true" className="size-4.5 shrink-0" />
          {t.count(n)}
        </>
      )}
    </p>
  );
}

/** The preview of a photo that is still only in the browser. */
export function NewPhotoImage({ url, n }: { url: string; n: number }) {
  // A local object URL: there is nothing for next/image to resize.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={t.newAlt(n)} className="absolute inset-0 size-full rounded-control object-cover" />;
}
