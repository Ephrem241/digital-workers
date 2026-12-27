import { Bell, ChartColumn, CreditCard, Headset, LayoutGrid, ScrollText, Settings, UserRound, UsersRound } from "lucide-react";
import type { ShellNavItem } from "@/components/shell/shell-nav";
import { can, type AdminAccess } from "@/lib/admin-access";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { mayUseSupport } from "@/lib/support";

/**
 * The admin sections this role may use. Hiding one is only tidiness: the
 * page and the database check the permission again. Settings is for every role,
 * because each admin has their own notifications there (spec 0016).
 */
export function adminNavItems(access: Pick<AdminAccess, "permissions" | "blocked">): ShellNavItem[] {
  const t = ADMIN_TEXT.nav;
  if (access.blocked) return [];
  const items: (ShellNavItem | false)[] = [
    { href: ROUTES.admin, label: t.dashboard, icon: <LayoutGrid />, exact: true },
    can(access, "workers") && { href: ROUTES.adminWorkers, label: t.workers, icon: <UsersRound /> },
    can(access, "customers") && { href: ROUTES.adminCustomers, label: t.customers, icon: <UserRound /> },
    can(access, "finance") && { href: ROUTES.adminPayments, label: t.transactions, icon: <CreditCard /> },
    can(access, "finance") && { href: ROUTES.adminReports, label: t.reports, icon: <ChartColumn /> },
    { href: ROUTES.adminSettings, label: t.settings, icon: <Settings /> },
    { href: ROUTES.adminAuditLog, label: t.auditLog, icon: <ScrollText /> },
    mayUseSupport(access) && { href: ROUTES.adminSupport, label: t.support, icon: <Headset /> },
    { href: ROUTES.adminNotifications, label: t.notifications, icon: <Bell /> },
  ];
  return items.filter((i) => i !== false);
}
