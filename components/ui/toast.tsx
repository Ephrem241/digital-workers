"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { ADMIN_TEXT } from "@/lib/constants";

const TOAST_MS = 6000;

type Toast = { id: number; message: string };
const ToastContext = createContext<(message: string) => void>(() => {});

/** Show a short success message. It stays while the admin moves to another page. */
export function useToast() {
  return useContext(ToastContext);
}

/**
 * Success messages in the corner, one at a time. The status region is always
 * in the page, so screen readers announce what is put in it. Errors never go
 * here: they stay beside the thing that failed.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const show = useCallback((message: string) => setToast((last) => ({ id: (last?.id ?? 0) + 1, message })), []);
  return (
    <ToastContext value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center sm:inset-x-auto sm:right-6 sm:bottom-6"
      >
        {toast && <ToastCard key={toast.id} message={toast.message} onClose={() => setToast(null)} />}
      </div>
    </ToastContext>
  );
}

/** Closes itself after 6 seconds, but never under the pointer or the focus. */
export function ToastCard({ message, onClose, stay = false }: { message: string; onClose: () => void; stay?: boolean }) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || stay) return;
    const timer = setTimeout(onClose, TOAST_MS);
    return () => clearTimeout(timer);
    // The timer restarts only when the pointer or focus leaves, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held, stay]);
  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-card border-l-4 border-success-bright bg-surface py-2 pr-2 pl-4 text-navy shadow-lg ring-1 ring-border"
    >
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success-bright text-white"
      >
        <Check strokeWidth={3} className="size-4" />
      </span>
      <p className="min-w-0 flex-1 py-1.5 text-small font-semibold break-words">{message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label={ADMIN_TEXT.toast.close}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-muted hover:text-navy"
      >
        <X aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
