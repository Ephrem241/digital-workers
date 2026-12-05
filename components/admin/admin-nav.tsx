"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderOpen, LayoutDashboard, Receipt, UserRound, UsersRound } from "lucide-react";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { key: "overview", href: ROUTES.admin, icon: LayoutDashboard },
  { key: "workers", href: ROUTES.adminWorkers, icon: UsersRound },
  { key: "categories", href: ROUTES.adminCategories, icon: FolderOpen },
  { key: "customers", href: ROUTES.adminCustomers, icon: UserRound },
  { key: "payments", href: ROUTES.adminPayments, icon: Receipt },
] as const;

function isCurrent(pathname: string, href: string): boolean {
  if (href === ROUTES.admin) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Marks the current section. Reads the URL, so render it inside <Suspense>
 * with <AdminNavLinks pathname={null} /> as the fallback.
 */
export function AdminNav() {
  return <AdminNavLinks pathname={usePathname()} />;
}

/** Tabs between admin sections. Plain links; scrolls sideways on narrow screens. */
export function AdminNavLinks({ pathname }: { pathname: string | null }) {
  const t = ADMIN_TEXT.nav;
  return (
    <nav aria-label={t.label} className="border-b border-border">
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {SECTIONS.map(({ key, href, icon: Icon }) => {
          const active = pathname !== null && isCurrent(pathname, href);
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 border-b-2 px-3 py-2 text-small font-semibold whitespace-nowrap transition-colors sm:px-4",
                  active
                    ? "border-green text-navy"
                    : "border-transparent text-muted hover:border-border hover:text-navy",
                )}
              >
                <Icon aria-hidden="true" className={cn("size-4", active && "text-green")} />
                {t[key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
