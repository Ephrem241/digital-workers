"use client";

import Link from "next/link";
import { useId } from "react";
import { ChevronDown, Settings, ShieldCheck, UserRound } from "lucide-react";
import { useDisclosure } from "@/components/ui/use-disclosure";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { AccountLogout } from "./account-logout";

/**
 * Initials avatar, short name and a small menu (My Profile, Settings,
 * Logout, and the admin dashboard for admins). A disclosure: Escape or a click outside closes it.
 */
export function AccountUserMenu({
  name,
  initials,
  role,
  showAdminLink = false,
  canSignOut,
}: {
  /** "Daniel M.", or "" when the customer has not set a name. */
  name: string;
  initials: string;
  /** Admin dashboard only: the role, under the name. */
  role?: string;
  /** Account pages, for admins only: a link to the admin dashboard. */
  showAdminLink?: boolean;
  canSignOut: boolean;
}) {
  const menuId = useId();
  const { open, setOpen, rootRef, buttonRef } = useDisclosure();
  const shown = name || ACCOUNT_TEXT.userMenu.fallbackName;

  const item = "flex min-h-11 items-center gap-3.5 rounded-control px-3 text-small font-medium text-navy hover:bg-surface-muted";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={role ? `${ACCOUNT_TEXT.userMenu.label(shown)}, ${role}` : ACCOUNT_TEXT.userMenu.label(shown)}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 items-center gap-3 rounded-full py-1 pr-2 pl-1 transition-colors hover:bg-surface-muted"
      >
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-full bg-green-50 text-small font-bold text-green-700 ring-2 ring-surface"
        >
          {initials || <UserRound className="size-5" />}
        </span>
        <span aria-hidden="true" className="hidden flex-col text-left sm:flex">
          <span className="font-semibold text-navy">{shown}</span>
          {role && <span className="text-caption text-muted">{role}</span>}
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
          {showAdminLink && (
            <li className="mb-1 border-b border-border pb-1">
              <Link href={ROUTES.admin} onClick={() => setOpen(false)} className={item}>
                <ShieldCheck aria-hidden="true" className="size-4.5 shrink-0" />
                {ACCOUNT_TEXT.nav.admin}
              </Link>
            </li>
          )}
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
