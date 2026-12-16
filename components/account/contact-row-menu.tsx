"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { EllipsisVertical, UserRound } from "lucide-react";
import { ACCOUNT_TEXT } from "@/lib/constants";

/** The "⋮" menu on a contact row. Escape or a click outside closes it. */
export function ContactRowMenu({ name, profileHref }: { name: string; profileHref: string }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={ACCOUNT_TEXT.contactActions.more(name)}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-11 items-center justify-center rounded-full text-navy transition-colors hover:bg-surface-muted"
      >
        <EllipsisVertical aria-hidden="true" className="size-5" />
      </button>
      <div
        id={menuId}
        hidden={!open}
        className="absolute top-full right-0 z-30 mt-1 w-48 rounded-card bg-surface p-2 shadow-card-hover ring-1 ring-border/60"
      >
        <Link
          href={profileHref}
          onClick={() => setOpen(false)}
          className="flex min-h-11 items-center gap-3 rounded-control px-3 text-small font-medium text-navy hover:bg-surface-muted"
        >
          <UserRound aria-hidden="true" className="size-4.5" />
          {ACCOUNT_TEXT.contacts.viewProfile}
        </Link>
      </div>
    </div>
  );
}
