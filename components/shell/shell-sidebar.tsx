import type { ReactNode } from "react";
import { AccountLogout } from "@/components/account/account-logout";
import { SiteLogo } from "@/components/layout/site-logo";
import { SkylinePlaceholder } from "@/components/ui/skyline-placeholder";
import { Swoosh } from "@/components/ui/swoosh";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";

/**
 * The navy sidebar from the lg breakpoint, shared by the account pages
 * (spec 0007) and the admin dashboard (spec 0010).
 */
export function ShellSidebar({
  label,
  nav,
  canSignOut,
}: {
  label: string;
  /** A <ShellNav>, or a Suspense boundary around one. */
  nav: ReactNode;
  canSignOut: boolean;
}) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-65 shrink-0 flex-col overflow-hidden bg-navy text-white lg:flex">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -left-16 h-28 w-[140%] -rotate-6 rounded-[50%] bg-green"
      />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-3 pt-8 pb-6">
        <div className="px-5 pb-10">
          <SiteLogo theme="dark" size="lg" href={ROUTES.home} />
        </div>
        <nav aria-label={label} className="flex flex-col">
          {nav}
          {canSignOut && (
            <div className="mt-6 border-t border-white/15 pt-6">
              <AccountLogout look="nav" />
            </div>
          )}
        </nav>
        <SidebarFooter />
      </div>
    </aside>
  );
}

/** Skyline (development placeholder until the art exists) and the tagline. */
function SidebarFooter() {
  const [first, second] = ACCOUNT_TEXT.tagline;
  return (
    <div className="mt-auto flex flex-col gap-6 pt-10">
      {process.env.NODE_ENV === "development" && <SkylinePlaceholder className="mx-2 min-h-20" />}
      <p className="-rotate-6 px-4 pb-10 font-script text-h3 leading-tight text-white">
        {first}
        <br />
        <span className="ml-6">{second}</span>
        <Swoosh className="mt-1 ml-10 h-3 w-40 text-accent" />
      </p>
    </div>
  );
}
