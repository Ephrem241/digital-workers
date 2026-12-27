import { Suspense } from "react";
import { SiteLogo } from "@/components/layout/site-logo";
import { ShellDrawer } from "@/components/shell/shell-drawer";
import { greetingName, shortName } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { getAdminAccess } from "@/lib/services/admin";
import { getCurrentUser } from "@/lib/services/auth";
import { initials } from "@/lib/worker-profile";
import { ACCOUNT_NAV_ITEMS } from "./account-nav";
import { AccountUserMenu } from "./account-user-menu";

/**
 * The bar above every account page: below lg the logo and the Menu button,
 * and at every size the account menu on the right. No notification bell:
 * there are no notifications yet (spec 0007).
 */
export function AccountTopbar({ canSignOut }: { canSignOut: boolean }) {
  return (
    <div className="flex min-h-18 items-center justify-between gap-3 px-4 pt-4 md:px-6 lg:justify-end lg:px-10 lg:pt-6">
      <div className="flex items-center gap-3 lg:hidden">
        <ShellDrawer
          logo={<SiteLogo theme="dark" href={ROUTES.home} />}
          label={ACCOUNT_TEXT.nav.label}
          menuLabel={ACCOUNT_TEXT.nav.menu}
          closeLabel={ACCOUNT_TEXT.nav.closeMenu}
          items={ACCOUNT_NAV_ITEMS}
          canSignOut={canSignOut}
        />
        <SiteLogo href={ROUTES.home} />
      </div>
      <Suspense fallback={<UserMenuSkeleton />}>
        <UserMenu canSignOut={canSignOut} />
      </Suspense>
    </div>
  );
}

async function UserMenu({ canSignOut }: { canSignOut: boolean }) {
  const [user, access] = await Promise.all([getCurrentUser(), getAdminAccess()]);
  // Signed out: the page itself redirects to log in.
  if (!user) return <UserMenuSkeleton />;
  const name = shortName(user.fullName);
  return (
    <AccountUserMenu
      name={name}
      initials={greetingName(user.fullName) ? initials(user.fullName) : ""}
      showAdminLink={access !== null}
      canSignOut={canSignOut}
    />
  );
}

export function UserMenuSkeleton() {
  return (
    <div aria-hidden="true" className="flex items-center gap-3">
      <span className="size-11 animate-pulse rounded-full bg-surface-muted motion-reduce:animate-none" />
      <span className="hidden h-4 w-20 animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none sm:block" />
    </div>
  );
}
