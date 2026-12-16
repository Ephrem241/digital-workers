import Link from "next/link";
import { House, LockKeyhole, Search, UserRound, type LucideIcon } from "lucide-react";
import { NAV_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const tabs: readonly { href: string; label: string; Icon: LucideIcon }[] = [
  { href: ROUTES.home, label: NAV_TEXT.tabs.home, Icon: House },
  { href: ROUTES.browse, label: NAV_TEXT.tabs.search, Icon: Search },
  // Account pages are protected; signed-out visitors are sent to log in first.
  { href: ROUTES.accountContacts, label: NAV_TEXT.tabs.contacts, Icon: LockKeyhole },
  { href: ROUTES.accountProfile, label: NAV_TEXT.tabs.profile, Icon: UserRound },
];

/**
 * Tab bar fixed to the bottom of the screen below the lg breakpoint, as in
 * the approved mobile design. The footer reserves space for it
 * (see SiteFooter), so it never covers content.
 */
export function MobileTabBar({ currentHref }: { currentHref: string }) {
  return (
    <nav
      aria-label={NAV_TEXT.tabsLabel}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-4">
        {tabs.map(({ href, label, Icon }) => {
          const current = href === currentHref;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 text-caption font-semibold transition-colors",
                  current ? "text-green" : "text-muted hover:text-navy",
                )}
              >
                <Icon aria-hidden="true" className={cn("size-6", current && "fill-green/15")} strokeWidth={2} />
                {label}
                {current && (
                  <span aria-hidden="true" className="absolute inset-x-5 bottom-1 h-0.5 rounded-full bg-green" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
