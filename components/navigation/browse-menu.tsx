"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, LayoutGrid } from "lucide-react";
import { CategoryIcon } from "@/components/categories/category-icon";
import { NAV_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Category } from "@/types";

export type BrowseMenuProps = {
  label: string;
  categories: readonly Category[];
  current: boolean;
  /** Classes shared with the other nav links (size, padding, colour). */
  linkClassName: string;
};

/**
 * "Browse Workers ▾" in the desktop header: a disclosure button that opens a
 * list of "All workers" and every category. Escape or a click outside closes
 * it, and Escape returns focus to the button.
 */
export function BrowseMenu({ label, categories, current, linkClassName }: BrowseMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const itemClass =
    "flex min-h-11 items-center gap-3 rounded-control px-3 text-small font-semibold text-navy transition-colors hover:bg-green-50 hover:text-green-700";

  return (
    <div
      ref={rootRef}
      className="relative"
      // Closes when keyboard focus leaves the menu.
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={NAV_TEXT.browseMenu.toggle(label)}
        onClick={() => setOpen((v) => !v)}
        className={cn(linkClassName, "gap-1")}
      >
        {label}
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")}
        />
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute top-full left-1/2 z-50 mt-2 w-64 -translate-x-1/2 rounded-card border border-border bg-surface p-2 shadow-card"
      >
        <ul className="flex flex-col">
          <li>
            <Link
              href={ROUTES.browse}
              aria-current={current ? "page" : undefined}
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              <LayoutGrid aria-hidden="true" className="size-5 text-green" />
              {NAV_TEXT.browseMenu.all}
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.slug}>
              <Link href={ROUTES.browseCategory(c.slug)} onClick={() => setOpen(false)} className={itemClass}>
                <CategoryIcon slug={c.slug} iconKey={c.iconKey} className="size-5 text-green" />
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
