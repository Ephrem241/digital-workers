import Link from "next/link";
import { Suspense } from "react";
import { UserRound } from "lucide-react";
import { MaintenanceBanner } from "@/components/layout/maintenance-banner";
import { SiteLogo } from "@/components/layout/site-logo";
import { ButtonLink } from "@/components/ui/button";
import { NAV_TEXT, ROUTES } from "@/lib/constants";
import { getSessionSummary } from "@/lib/services/auth";
import { getPopularCategories } from "@/lib/services/categories";
import { cn } from "@/lib/utils";
import type { Category } from "@/types";
import { BrowseMenu } from "./browse-menu";
import { MobileMenu } from "./mobile-menu";
import { MobileTabBar } from "./mobile-tab-bar";

export type SiteHeaderProps = {
  /** href of the current page, to mark it in the navigation. */
  currentHref?: string;
};

export function SiteHeader({ currentHref = ROUTES.home }: SiteHeaderProps) {
  return (
    <>
      <header id="top" className="sticky top-0 z-40 lg:border-b lg:border-border/70 bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-navy focus:px-4 focus:py-3 focus:font-semibold focus:text-white"
        >
          {NAV_TEXT.skipToContent}
        </a>
        <div className="relative mx-auto flex h-16 w-full max-w-content items-center justify-between gap-4 px-4 md:px-6 lg:h-18 lg:gap-6 lg:px-10">
          <SiteLogo href={ROUTES.home} />

          {/* Categories for the Browse dropdown stream in; until then it is a plain link. */}
          <Suspense fallback={<NavLinks currentHref={currentHref} className="hidden lg:block" />}>
            <HeaderNav currentHref={currentHref} />
          </Suspense>

          {/* Reads the session cookie, so it streams in; the rest of the header is static. */}
          <Suspense fallback={<HeaderAccount signedIn={null} />}>
            <SessionHeaderAccount />
          </Suspense>
        </div>
      </header>
      <MaintenanceBanner />
      <MobileTabBar currentHref={currentHref} />
    </>
  );
}

async function HeaderNav({ currentHref }: { currentHref: string }) {
  // Empty when the database fails: the dropdown still offers "All workers".
  const categories = await getPopularCategories();
  return <NavLinks currentHref={currentHref} categories={categories} className="hidden lg:block" />;
}

async function SessionHeaderAccount() {
  const { signedIn } = await getSessionSummary();
  return <HeaderAccount signedIn={signedIn} />;
}

/**
 * Account links (desktop) and the mobile menu. `signedIn` is null while the
 * session is loading; the space is kept so the header does not jump.
 */
function HeaderAccount({ signedIn }: { signedIn: boolean | null }) {
  return (
    <>
      <div className="hidden min-w-56 items-center justify-end gap-3 lg:flex">
        {signedIn === true && (
          <ButtonLink
            href={ROUTES.account}
            variant="outline"
            size="md"
            leadingIcon={<UserRound aria-hidden="true" className="size-4" />}
          >
            {NAV_TEXT.account}
          </ButtonLink>
        )}
        {signedIn === false && <GuestActions />}
      </div>
      {/* Phones and tablets: account links live in the bottom tab bar and the menu. */}
      <div className="flex items-center gap-2 lg:hidden">
        <MobileMenu signedIn={signedIn} />
      </div>
    </>
  );
}

/**
 * Primary navigation links; the current page is green with an underline.
 * With `categories`, "Browse Workers" becomes a dropdown of categories.
 */
export function NavLinks({
  currentHref,
  categories,
  dense = false,
  className,
}: {
  currentHref: string;
  categories?: readonly Category[];
  /** Tighter link padding, for narrow previews. */
  dense?: boolean;
  className?: string;
}) {
  return (
    <nav aria-label={NAV_TEXT.primaryLabel} className={className}>
      <ul className="flex items-center gap-1">
        {NAV_TEXT.links.map((link) => {
          const current = link.href === currentHref;
          const linkClass = cn(
            "relative inline-flex min-h-11 items-center rounded-control text-small font-semibold whitespace-nowrap transition-colors hover:text-green",
            dense ? "px-2 after:inset-x-2" : "px-3 after:inset-x-3",
            current
              ? "text-green after:absolute after:bottom-1 after:h-0.5 after:rounded-full after:bg-green"
              : "text-navy",
          );
          if (categories && link.href === ROUTES.browse) {
            return (
              <li key={link.href}>
                <BrowseMenu label={link.label} categories={categories} current={current} linkClassName={linkClass} />
              </li>
            );
          }
          return (
            <li key={link.href}>
              <Link href={link.href} aria-current={current ? "page" : undefined} className={linkClass}>
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Login and Sign up, as shown to a signed-out visitor. */
export function GuestActions({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <div className="flex items-center gap-3">
      <ButtonLink href={ROUTES.login} variant="outline" size={size} leadingIcon={<UserRound aria-hidden="true" />}>
        {NAV_TEXT.login}
      </ButtonLink>
      <ButtonLink href={ROUTES.signup} variant="primary" size={size}>
        {NAV_TEXT.signup}
      </ButtonLink>
    </div>
  );
}
