"use client";

import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { ToastProvider } from "@/components/ui/toast";
import { ADMIN_TEXT, NAV_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Frame for every admin page (spec 0010): the sidebar from lg up, which the
 * top bar button can hide to give tables and charts more room, and a drawer
 * below lg. Holds no data: the menu, drawer and account arrive as slots.
 */
export function AdminShell({
  sidebar,
  drawer,
  account,
  children,
}: {
  sidebar: ReactNode;
  drawer: ReactNode;
  account: ReactNode;
  children: ReactNode;
}) {
  const [hidden, setHidden] = useState(false);
  return (
    <div className="flex flex-1 bg-admin-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-navy focus:px-4 focus:py-3 focus:font-semibold focus:text-white"
      >
        {NAV_TEXT.skipToContent}
      </a>
      <div className={cn("contents", hidden && "lg:hidden")}>{sidebar}</div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative flex min-h-18 items-center justify-between gap-3 border-b border-border bg-surface px-4 md:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            {drawer}
            <button
              type="button"
              aria-expanded={!hidden}
              aria-label={hidden ? ADMIN_TEXT.nav.showSidebar : ADMIN_TEXT.nav.hideSidebar}
              onClick={() => setHidden((v) => !v)}
              className="hidden size-11 items-center justify-center rounded-full text-navy transition-colors hover:bg-surface-muted lg:inline-flex"
            >
              <Menu aria-hidden="true" className="size-6" />
            </button>
          </div>
          {account}
        </div>
        <main id="main" className="flex-1 px-4 pt-6 pb-16 md:px-6 lg:px-10 lg:pt-8 lg:pb-12">
          <ToastProvider>
            <div className="mx-auto flex w-full max-w-content flex-col gap-6">{children}</div>
          </ToastProvider>
        </main>
      </div>
    </div>
  );
}
