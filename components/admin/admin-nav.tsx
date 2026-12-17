import { ChartColumn, CreditCard, LayoutGrid, ScrollText, Settings, UserRound, UsersRound } from "lucide-react";
import type { ShellNavItem } from "@/components/shell/shell-nav";
import { can, type AdminAccess } from "@/lib/admin-access";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

/**
 * The admin sections this role may use. Hiding one is only tidiness: the
 * page and the database check the permission again. Reports and Settings do
 * not exist yet, so they are plain text, not links (spec 0010).
 */
export function adminNavItems(access: Pick<AdminAccess, "permissions">): ShellNavItem[] {
  const t = ADMIN_TEXT.nav;
  const items: (ShellNavItem | false)[] = [
    { href: ROUTES.admin, label: t.dashboard, icon: <LayoutGrid />, exact: true },
    can(access, "workers") && { href: ROUTES.adminWorkers, also: ROUTES.adminCategories, label: t.workers, icon: <UsersRound /> },
    can(access, "customers") && { href: ROUTES.adminCustomers, label: t.customers, icon: <UserRound /> },
    can(access, "finance") && { href: ROUTES.adminPayments, label: t.transactions, icon: <CreditCard /> },
    can(access, "finance") && { label: t.reports, note: t.comingSoon, icon: <ChartColumn /> },
    can(access, "roles") && { label: t.settings, note: t.comingSoon, icon: <Settings /> },
    { href: ROUTES.adminAuditLog, label: t.auditLog, icon: <ScrollText /> },
  ];
  return items.filter((i) => i !== false);
}
