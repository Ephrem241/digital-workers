import type { ReactNode } from "react";
import { AccountUserMenu } from "@/components/account/account-user-menu";
import { UserMenuSkeleton } from "@/components/account/account-topbar";
import { SiteLogo } from "@/components/layout/site-logo";
import { ShellDrawer } from "@/components/shell/shell-drawer";
import { ShellNav } from "@/components/shell/shell-nav";
import { greetingName, shortName } from "@/lib/account";
import type { AdminAccess } from "@/lib/admin-access";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { initials } from "@/lib/worker-profile";
import { adminNavItems } from "./admin-nav";

/* The parts of the admin frame that depend on who is signed in. */

/** null while the role is loading, or when the visitor is not an admin. */
type Props = { access: AdminAccess | null };

export function AdminSidebarNav({ access }: Props) {
  return access ? <ShellNav items={adminNavItems(access)} /> : <NavSkeleton />;
}

export function AdminDrawer({ access, canSignOut }: Props & { canSignOut: boolean }): ReactNode {
  const t = ADMIN_TEXT.nav;
  return (
    <div className="flex items-center gap-2 lg:hidden">
      <ShellDrawer
        logo={<SiteLogo theme="dark" href={ROUTES.home} />}
        look="icon"
        label={t.label}
        menuLabel={t.menu}
        closeLabel={t.closeMenu}
        items={access ? adminNavItems(access) : []}
        canSignOut={canSignOut}
      />
      <SiteLogo href={ROUTES.home} />
    </div>
  );
}

export function AdminUserMenu({ access, canSignOut }: Props & { canSignOut: boolean }) {
  if (!access) return <UserMenuSkeleton />;
  return (
    <AccountUserMenu
      name={shortName(access.fullName)}
      initials={greetingName(access.fullName) ? initials(access.fullName) : ""}
      role={ADMIN_TEXT.roles[access.role]}
      canSignOut={canSignOut}
    />
  );
}

function NavSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-2 motion-reduce:animate-none">
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className="h-12 rounded-xl bg-white/5" />
      ))}
    </div>
  );
}
