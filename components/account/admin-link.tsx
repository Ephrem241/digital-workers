import { ShieldCheck } from "lucide-react";
import { ShellNav } from "@/components/shell/shell-nav";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { getAdminAccess } from "@/lib/services/admin";

/**
 * Sidebar link from the account pages to the admin dashboard, for admins
 * only. Reads the role from Postgres, so render it inside <Suspense>. Only a
 * shortcut: /admin and the database check the role themselves.
 */
export async function AdminSidebarLink() {
  return (await getAdminAccess()) ? <AdminSidebarLinkView /> : null;
}

export function AdminSidebarLinkView() {
  return (
    <div className="pt-2">
      <ShellNav items={[{ href: ROUTES.admin, label: ACCOUNT_TEXT.nav.admin, icon: <ShieldCheck /> }]} />
    </div>
  );
}
