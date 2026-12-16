"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Heart, History, LayoutGrid, Lock, Settings, UserRound, type LucideIcon } from "lucide-react";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; Icon: LucideIcon; exact?: boolean };

const t = ACCOUNT_TEXT.nav;

export const ACCOUNT_NAV_ITEMS: readonly NavItem[] = [
  { href: ROUTES.account, label: t.dashboard, Icon: LayoutGrid, exact: true },
  { href: ROUTES.accountFavorites, label: t.favorites, Icon: Heart },
  { href: ROUTES.accountContacts, label: t.contacts, Icon: Lock },
  { href: ROUTES.accountPurchases, label: t.purchases, Icon: History },
  { href: ROUTES.accountProfile, label: t.profile, Icon: UserRound },
  { href: ROUTES.accountSecurity, label: t.settings, Icon: Settings },
];

function isCurrent(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Sidebar and drawer links. Plain links, marked with aria-current on the
 * current section. The URL is only known at request time, so the marked
 * list streams in; until then the same links show unmarked.
 */
export function AccountNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavList pathname={null} onNavigate={onNavigate} />}>
      <CurrentNavList onNavigate={onNavigate} />
    </Suspense>
  );
}

function CurrentNavList({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />;
}

function NavList({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-2">
      {ACCOUNT_NAV_ITEMS.map((item) => {
        const current = pathname !== null && isCurrent(pathname, item);
        const { Icon } = item;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-12 items-center gap-3.5 rounded-xl px-4 text-body font-medium transition-colors",
                current
                  ? "bg-green font-semibold text-white shadow-glow-green"
                  : "text-white/90 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon aria-hidden="true" className="size-5.5 shrink-0" />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
