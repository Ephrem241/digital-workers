"use client";

import { useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { CircleCheck, FileText, ImageIcon, Paperclip, TriangleAlert, X } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { SUPPORT_TEXT } from "@/lib/constants";
import { discardSupportFile } from "@/lib/services/support-actions";
import { MAX_FILES } from "@/lib/support";
import { uploadSupportFile } from "@/lib/support-upload";
import { cn } from "@/lib/utils";

const t = SUPPORT_TEXT.files;

type Picked = { key: string; name: string; type: string; size: number; percent: number; id: string | null; error: string | null };

/** The files chosen for one message. They upload at once, so sending is quick. */
export function useFiles() {
  const { getToken } = useAuth();
  const [files, setFiles] = useState<Picked[]>([]);
  const [error, setError] = useState<string>();
  const removed = useRef(new Set<string>());

  function add(chosen: readonly File[]) {
    const room = MAX_FILES - files.length;
    setError(chosen.length > room ? t.errors.many : undefined);
    for (const file of chosen.slice(0, Math.max(0, room))) {
      const key = crypto.randomUUID();
      const set = (change: Partial<Picked>) => setFiles((all) => all.map((f) => (f.key === key ? { ...f, ...change } : f)));
      setFiles((all) => [...all, { key, name: file.name, type: file.type, size: file.size, percent: 0, id: null, error: null }]);
      void uploadSupportFile(file, getToken, (percent) => set({ percent })).then((r) => {
        if (!r.ok) return set({ error: r.message });
        // Taken away while it was still on its way.
        if (removed.current.has(key)) return void discardSupportFile(r.id);
        set({ id: r.id, size: r.size });
      });
    }
  }

  function remove(key: string) {
    removed.current.add(key);
    const id = files.find((f) => f.key === key)?.id;
    if (id) void discardSupportFile(id);
    setFiles((all) => all.filter((f) => f.key !== key));
    setError(undefined);
  }

  return {
    files,
    error,
    add,
    remove,
    /** After sending: they belong to the message now. */
    clear: () => {
      setFiles([]);
      setError(undefined);
    },
    /** Every file is there and checked. */
    ready: files.every((f) => f.id !== null),
    ids: files.flatMap((f) => (f.id ? [f.id] : [])),
  };
}

/** `look`: a large dashed area on the request form, a button beside a reply. */
export function FilePicker({ id, state, look, disabled }: { id: string; state: ReturnType<typeof useFiles>; look: "area" | "button"; disabled?: boolean }) {
  const { files, error, add, remove } = state;
  const full = files.length >= MAX_FILES || disabled;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <input
        id={id}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,application/pdf"
        disabled={full}
        aria-describedby={`${id}-rules`}
        onChange={(event) => {
          add([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
        className="peer sr-only"
      />
      <label
        htmlFor={id}
        className={cn(
          "cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green peer-disabled:cursor-not-allowed peer-disabled:opacity-60",
          look === "area"
            ? "flex min-h-19 items-center justify-center gap-3 rounded-control border-[1.5px] border-dashed border-border bg-surface px-4 py-3 text-navy hover:border-green"
            : buttonClasses({ variant: "ghost", size: "md", className: "self-start border border-border" }),
        )}
      >
        <Paperclip aria-hidden="true" className={look === "area" ? "size-6 shrink-0" : undefined} />
        {look === "area" ? (
          <span className="flex flex-col">
            <span className="text-small font-semibold">{t.add}</span>
            <span id={`${id}-rules`} className="text-caption text-text">
              {t.rules}
            </span>
          </span>
        ) : (
          t.addShort
        )}
      </label>
      {look === "button" && (
        <p id={`${id}-rules`} className="text-caption text-text">
          {t.rules}
        </p>
      )}
      {error && (
        <p role="alert" className="text-small font-medium text-error">
          {error}
        </p>
      )}
      {files.length > 0 && (
        <ul aria-label={t.chosen} className="flex flex-col gap-2">
          {files.map((f) => (
            <li key={f.key} className="flex min-h-13 items-center gap-3 rounded-control border border-border bg-surface pl-3 text-small">
              <span aria-hidden="true" className={cn("shrink-0 [&_svg]:size-5", f.error ? "text-error" : f.id ? "text-green" : "text-navy")}>
                {f.error ? <TriangleAlert /> : f.id ? <CircleCheck /> : f.type === "application/pdf" ? <FileText /> : <ImageIcon />}
              </span>
              <span className="min-w-0 flex-1 py-1.5">
                <span className="block truncate font-medium text-navy">{f.name}</span>
                {f.error ? (
                  <span role="alert" className="text-caption font-medium text-error">
                    {f.error}
                  </span>
                ) : (
                  <span className="text-caption text-text">
                    {f.id ? `${t.size(f.size)} · ${t.ready}` : f.percent >= 100 ? t.checking : t.uploading(f.percent)}
                  </span>
                )}
                {!f.id && !f.error && (
                  <span aria-hidden="true" className="mt-1 block h-1 overflow-hidden rounded-full bg-surface-muted">
                    <span className="block h-full bg-green transition-[width]" style={{ width: `${f.percent}%` }} />
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => remove(f.key)}
                aria-label={t.remove(f.name)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-navy hover:bg-surface-muted"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
