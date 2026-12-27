"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ShellNavItem = {
  label: string;
  /** A Lucide icon element; sized here. */
  icon: ReactNode;
  /** Leave out for a section that does not exist yet: plain text, not a link. */
  href?: string;
  /** Shown beside an item without a link, for example "Coming soon". */
  note?: string;
  /** Shown at the end of a link, for example a count of unread replies. */
  badge?: ReactNode;
  /** Current only on exactly this path (the dashboard). */
  exact?: boolean;
  /** Another path that belongs to this section. */
  also?: string;
};

function isCurrent(pathname: string, item: ShellNavItem): boolean {
  if (!item.href) return false;
  if (item.exact) return pathname === item.href;
  return [item.href, item.also].some((p) => p !== undefined && (pathname === p || pathname.startsWith(`${p}/`)));
}

/**
 * Sidebar and drawer links. Plain links, marked with aria-current on the
 * current section. The URL is only known at request time, so the marked
 * list streams in; until then the same links show unmarked.
 */
export function ShellNav(props: { items: readonly ShellNavItem[]; onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavList {...props} pathname={null} />}>
      <CurrentNavList {...props} />
    </Suspense>
  );
}

function CurrentNavList(props: { items: readonly ShellNavItem[]; onNavigate?: () => void }) {
  return <NavList {...props} pathname={usePathname()} />;
}

const row = "flex min-h-12 items-center gap-3.5 rounded-xl px-4 text-body font-medium [&_svg]:size-5.5 [&_svg]:shrink-0";

function NavList({
  items,
  pathname,
  onNavigate,
}: {
  items: readonly ShellNavItem[];
  pathname: string | null;
  onNavigate?: () => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => {
        if (!item.href) {
          return (
            <li key={item.label} className={cn(row, "text-white/75")}>
              <span aria-hidden="true" className="contents">{item.icon}</span>
              {item.label}
              {item.note && (
                <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-caption whitespace-nowrap">{item.note}</span>
              )}
            </li>
          );
        }
        const current = pathname !== null && isCurrent(pathname, item);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={cn(
                row,
                "transition-colors",
                current
                  ? "bg-green font-semibold text-white shadow-glow-green"
                  : "text-white/90 hover:bg-white/10 hover:text-white",
              )}
            >
              <span aria-hidden="true" className="contents">{item.icon}</span>
              {item.label}
              {item.badge}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
