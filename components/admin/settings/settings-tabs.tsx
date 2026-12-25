"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Bell, CreditCard, LayoutGrid, Server, Settings, ShieldCheck, Tag, UsersRound } from "lucide-react";
import type { SettingsTab } from "@/lib/admin-settings";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const ICONS: Record<SettingsTab, ReactNode> = {
  general: <Settings />,
  admins: <UsersRound />,
  categories: <LayoutGrid />,
  pricing: <Tag />,
  payments: <CreditCard />,
  notifications: <Bell />,
  security: <ShieldCheck />,
  system: <Server />,
};

/** The tabs this role may use, as links. On small screens they scroll sideways inside their own bar. */
export function SettingsTabs({
  tabs,
  base = ROUTES.adminSettingsTab(""),
}: {
  tabs: readonly SettingsTab[];
  /** Design system previews only. */
  base?: string;
}) {
  const path = usePathname();
  const currentRef = useRef<HTMLAnchorElement>(null);

  // Bring the current tab into view without moving the page.
  useEffect(() => {
    const link = currentRef.current;
    const bar = link?.closest("ul");
    if (!link || !bar) return;
    bar.scrollLeft = link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2;
  }, [path]);

  return (
    <nav aria-label={ADMIN_TEXT.settings.tabsLabel} className="-mx-4 md:-mx-6 lg:mx-0">
      <ul className="relative flex gap-2 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:thin] md:px-6 lg:px-0">
        {tabs.map((tab) => {
          const href = base + tab;
          const current = path === href;
          return (
            <li key={tab} className="shrink-0">
              <Link
                ref={current ? currentRef : undefined}
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center gap-2 rounded-control px-4 text-small font-semibold whitespace-nowrap transition-[background-color,box-shadow] [&_svg]:size-5",
                  current
                    ? "bg-green text-white shadow-glow-green"
                    : "border border-border bg-surface text-navy hover:border-green",
                )}
              >
                <span aria-hidden="true" className="contents">{ICONS[tab]}</span>
                {ADMIN_TEXT.settings.tabs[tab]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
