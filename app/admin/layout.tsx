import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminDrawer, AdminSidebarNav, AdminUserMenu } from "@/components/admin/admin-frame";
import { AdminShell } from "@/components/admin/admin-shell";
import { LiveBell } from "@/components/admin/notifications/live-bell";
import { ShellSidebar } from "@/components/shell/shell-sidebar";
import { bellItems } from "@/lib/admin-notifications";
import { isClerkConfigured } from "@/lib/clerk";
import { ADMIN_TEXT } from "@/lib/constants";
import { getAdminAccess } from "@/lib/services/admin";
import { getUnreadNotifications } from "@/lib/services/admin-notifications";

export const metadata: Metadata = {
  title: { template: `%s · ${ADMIN_TEXT.label}`, default: ADMIN_TEXT.label },
  robots: { index: false, follow: false },
};

/**
 * Frame for every admin page (spec 0010): no site header or footer. Only the
 * menu, the name and the role depend on the admin, and they stream in. Each
 * page checks the permission it needs (requireAdmin) inside its own
 * <Suspense> boundary, and the database checks again on every read and write.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const canSignOut = isClerkConfigured();
  return (
    <AdminShell
      sidebar={
        <ShellSidebar
          label={ADMIN_TEXT.nav.label}
          canSignOut={canSignOut}
          nav={
            <Suspense fallback={<AdminSidebarNav access={null} />}>
              <SidebarNav />
            </Suspense>
          }
        />
      }
      drawer={
        <Suspense fallback={<AdminDrawer access={null} canSignOut={canSignOut} />}>
          <Drawer canSignOut={canSignOut} />
        </Suspense>
      }
      account={
        <div className="flex items-center gap-2 sm:gap-3">
          <Suspense fallback={null}>
            <Bell />
          </Suspense>
          <Suspense fallback={<AdminUserMenu access={null} canSignOut={canSignOut} />}>
            <UserMenu canSignOut={canSignOut} />
          </Suspense>
        </div>
      }
    >
      {children}
    </AdminShell>
  );
}

async function SidebarNav() {
  return <AdminSidebarNav access={await getAdminAccess()} />;
}

async function Drawer({ canSignOut }: { canSignOut: boolean }) {
  return <AdminDrawer access={await getAdminAccess()} canSignOut={canSignOut} />;
}

async function Bell() {
  const access = await getAdminAccess();
  if (!access || access.blocked) return null;
  const unread = await getUnreadNotifications();
  return <LiveBell data={unread && { unread: unread.unread, items: bellItems(unread.items, access, new Date()) }} />;
}

async function UserMenu({ canSignOut }: { canSignOut: boolean }) {
  return <AdminUserMenu access={await getAdminAccess()} canSignOut={canSignOut} />;
}
