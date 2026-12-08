"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { buttonClasses } from "@/components/ui/button";
import { NAV_TEXT, ROUTES } from "@/lib/constants";

/**
 * Compact navigation for screens below the lg breakpoint. `signedIn` is null
 * while the session is still loading; account links are left out until known.
 */
export function MobileMenu({ signedIn }: { signedIn: boolean | null }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={rootRef} className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? NAV_TEXT.closeMenu : NAV_TEXT.openMenu}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-12 items-center justify-center rounded-full bg-surface text-navy shadow-md ring-1 ring-border/60 transition-colors hover:bg-green-50 hover:text-green"
      >
        {open ? <X aria-hidden="true" className="size-6" /> : <Menu aria-hidden="true" className="size-6" />}
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="absolute inset-x-0 top-full border-b border-border bg-surface shadow-md"
      >
        <nav aria-label={NAV_TEXT.primaryLabel} className="mx-auto max-w-content px-4 py-4 md:px-6">
          <ul className="flex flex-col">
            {NAV_TEXT.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={close}
                  className="flex min-h-12 items-center rounded-control px-3 font-semibold text-navy hover:bg-surface-muted"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          {signedIn === true && (
            <div className="mt-4 border-t border-border pt-4">
              <Link
                href={ROUTES.account}
                onClick={close}
                className={buttonClasses({ variant: "outline", size: "md", fullWidth: true })}
              >
                {NAV_TEXT.account}
              </Link>
            </div>
          )}
          {signedIn === false && (
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
              <Link href={ROUTES.login} onClick={close} className={buttonClasses({ variant: "outline", size: "md" })}>
                {NAV_TEXT.login}
              </Link>
              <Link href={ROUTES.signup} onClick={close} className={buttonClasses({ variant: "primary", size: "md" })}>
                {NAV_TEXT.signup}
              </Link>
            </div>
          )}
        </nav>
      </div>
    </div>
  );
}
