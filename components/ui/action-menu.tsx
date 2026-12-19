"use client";

import Link from "next/link";
import { useId, useLayoutEffect, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDisclosure } from "./use-disclosure";

export type ActionMenuItem = { key: string; label: string; icon: ReactNode; danger?: boolean } & (
  | { href: string; onSelect?: undefined }
  | { onSelect: () => void; href?: undefined }
);

/**
 * A "…" button that opens a short list of actions. Escape, a press outside or
 * moving focus away closes it. Choosing an action returns focus to the button
 * first, so a dialog it opens gives focus back there.
 */
export function ActionMenu({ label, items, className }: { label: string; items: readonly ActionMenuItem[]; className?: string }) {
  const { open, setOpen, rootRef, buttonRef } = useDisclosure();
  const panelId = useId();
  // Next.js keeps left pages in memory: don't come back to an open menu.
  useLayoutEffect(() => () => setOpen(false), [setOpen]);

  const look = (danger?: boolean) =>
    cn(
      "flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-small font-semibold [&_svg]:size-5 [&_svg]:shrink-0",
      danger ? "text-error hover:bg-error-50" : "text-navy hover:bg-surface-muted",
    );

  return (
    <div
      ref={rootRef}
      className={cn("relative", className)}
      onBlur={(event) => {
        if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-9 items-center justify-center rounded-control border border-border bg-surface text-navy shadow-sm transition-colors hover:border-green pointer-coarse:size-11"
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </button>
      <ul
        id={panelId}
        hidden={!open}
        className="absolute top-full right-0 z-30 mt-2 w-52 rounded-card bg-surface p-2 shadow-card-hover ring-1 ring-border"
      >
        {items.map((item) => (
          <li key={item.key}>
            {item.href !== undefined ? (
              <Link href={item.href} onClick={() => setOpen(false)} className={look(item.danger)}>
                <span aria-hidden="true" className="contents">{item.icon}</span>
                {item.label}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  buttonRef.current?.focus();
                  setOpen(false);
                  item.onSelect();
                }}
                className={look(item.danger)}
              >
                <span aria-hidden="true" className="contents">{item.icon}</span>
                {item.label}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
