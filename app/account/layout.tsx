import { Suspense } from "react";
import { ACCOUNT_NAV_ITEMS } from "@/components/account/account-nav";
import { AccountTopbar } from "@/components/account/account-topbar";
import { AdminSidebarLink } from "@/components/account/admin-link";
import { MaintenanceBanner } from "@/components/layout/maintenance-banner";
import { ShellNav } from "@/components/shell/shell-nav";
import { ShellSidebar } from "@/components/shell/shell-sidebar";
import { isClerkConfigured } from "@/lib/clerk";
import { ACCOUNT_TEXT, NAV_TEXT } from "@/lib/constants";

/**
 * Shell for every account page (spec 0007): the navy sidebar from lg up, a
 * top bar with the account menu, and the page. No site header or footer.
 * Static; anything that reads the customer streams in inside <Suspense>.
 */
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  const canSignOut = isClerkConfigured();
  return (
    <div className="flex flex-1 bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-navy focus:px-4 focus:py-3 focus:font-semibold focus:text-white"
      >
        {NAV_TEXT.skipToContent}
      </a>
      <ShellSidebar
        label={ACCOUNT_TEXT.nav.label}
        nav={
          <>
            <ShellNav items={ACCOUNT_NAV_ITEMS} />
            <Suspense fallback={null}>
              <AdminSidebarLink />
            </Suspense>
          </>
        }
        canSignOut={canSignOut}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <AccountTopbar canSignOut={canSignOut} />
        <MaintenanceBanner />
        <main id="main" className="flex-1 px-4 pt-2 pb-16 md:px-6 lg:px-10 lg:pb-12">
          <div className="mx-auto w-full max-w-content">{children}</div>
        </main>
      </div>
    </div>
  );
}
