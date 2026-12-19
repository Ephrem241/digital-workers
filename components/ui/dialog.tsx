"use client";

import { useId, useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/**
 * A modal dialog on the native <dialog>: the browser keeps focus inside, makes
 * the page behind it inert and returns focus when it closes. Render it only
 * while it is open. Escape asks to close, unless `busy`.
 *
 * It is placed at the end of <body>: its content is a form, and HTML allows no
 * form inside another one, such as the worker form.
 *
 * Enter in a field presses the main button. Put Cancel first in `actions`:
 * with no field, it then gets the first focus.
 */
export function Dialog({
  title,
  description,
  busy = false,
  onClose,
  onSubmit,
  actions,
  children,
}: {
  title: string;
  description?: ReactNode;
  /** Work is running: Escape does nothing. */
  busy?: boolean;
  onClose: () => void;
  onSubmit?: () => void;
  actions: ReactNode;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // React events still bubble to the form that opened the dialog: stop here.
    event.stopPropagation();
    if (!busy) onSubmit?.();
  }

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-text` : undefined}
      onCancel={(event) => {
        // A file picker inside the dialog also sends "cancel", which bubbles.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!busy) onClose();
      }}
      // Browsers may force a close on a second Escape.
      onClose={() => {
        if (ref.current && !ref.current.open) onClose();
      }}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto rounded-card border border-border bg-surface p-5 text-text shadow-lg sm:p-6",
        "backdrop:bg-navy/40",
      )}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h2 id={`${id}-title`} className="text-h4 break-words">
            {title}
          </h2>
          {description && (
            <div id={`${id}-text`} className="text-small text-text">
              {description}
            </div>
          )}
        </div>
        {children}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">{actions}</div>
      </form>
    </dialog>,
    document.body,
  );
}
