"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { AccountLogout } from "./account-logout";
import { AccountNavLinks } from "./account-nav-links";

/**
 * The account links below the lg breakpoint: a "Menu" button that opens the
 * sidebar as a drawer. Escape, the close button, the backdrop or following a
 * link close it; Escape, close and backdrop return focus to the Menu button.
 */
export function AccountDrawer({ canSignOut }: { canSignOut: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      // Keep focus inside the drawer while it is open.
      const items = panel.querySelectorAll<HTMLElement>("a, button:not([disabled])");
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 font-semibold text-navy shadow-md ring-1 ring-border/60 transition-colors hover:bg-green-50 hover:text-green"
      >
        <Menu aria-hidden="true" className="size-5" />
        {ACCOUNT_TEXT.nav.menu}
      </button>

      <div
        aria-hidden="true"
        onClick={close}
        className={cn(
          "fixed inset-0 z-50 bg-navy/40 transition-opacity motion-reduce:transition-none",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-modal="true"
        aria-label={ACCOUNT_TEXT.nav.label}
        hidden={!open}
        className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-navy px-3 pt-5 pb-8 text-white shadow-lg"
      >
        <div className="flex items-center justify-between gap-3 pb-8 pl-3">
          <Logo theme="dark" href={ROUTES.home} />
          <button
            type="button"
            onClick={close}
            aria-label={ACCOUNT_TEXT.nav.closeMenu}
            className="inline-flex size-11 items-center justify-center rounded-full text-white hover:bg-white/10"
          >
            <X aria-hidden="true" className="size-6" />
          </button>
        </div>
        <nav aria-label={ACCOUNT_TEXT.nav.label}>
          <AccountNavLinks onNavigate={() => setOpen(false)} />
          {canSignOut && (
            <div className="mt-6 border-t border-white/15 pt-6">
              <AccountLogout look="nav" />
            </div>
          )}
        </nav>
      </div>
    </div>
  );
}
