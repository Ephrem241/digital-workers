"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Settings, UserRound } from "lucide-react";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { AccountLogout } from "./account-logout";

/**
 * Initials avatar, short name and a small menu (My Profile, Settings,
 * Logout). A disclosure: Escape or a click outside closes it.
 */
export function AccountUserMenu({
  name,
  initials,
  canSignOut,
}: {
  /** "Daniel M.", or "" when the customer has not set a name. */
  name: string;
  initials: string;
  canSignOut: boolean;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const shown = name || ACCOUNT_TEXT.userMenu.fallbackName;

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

  const item = "flex min-h-11 items-center gap-3.5 rounded-control px-3 text-small font-medium text-navy hover:bg-surface-muted";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={ACCOUNT_TEXT.userMenu.label(shown)}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 items-center gap-3 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-surface-muted"
      >
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-full bg-green-50 text-small font-bold text-green-700 ring-2 ring-surface"
        >
          {initials || <UserRound className="size-5" />}
        </span>
        <span aria-hidden="true" className="hidden font-semibold text-navy sm:inline">
          {shown}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 text-navy transition-transform motion-reduce:transition-none", open && "rotate-180")}
        />
      </button>

      <div
        id={menuId}
        hidden={!open}
        className="absolute top-full right-0 z-40 mt-2 w-56 rounded-card bg-surface p-2 shadow-card-hover ring-1 ring-border/60"
      >
        <ul className="flex flex-col">
          <li>
            <Link href={ROUTES.accountProfile} onClick={() => setOpen(false)} className={item}>
              <UserRound aria-hidden="true" className="size-4.5 shrink-0" />
              {ACCOUNT_TEXT.nav.profile}
            </Link>
          </li>
          <li>
            <Link href={ROUTES.accountSecurity} onClick={() => setOpen(false)} className={item}>
              <Settings aria-hidden="true" className="size-4.5 shrink-0" />
              {ACCOUNT_TEXT.nav.settings}
            </Link>
          </li>
          {canSignOut && (
            <li className="mt-1 border-t border-border pt-1">
              <AccountLogout look="menu" />
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
