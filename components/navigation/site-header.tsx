import Link from "next/link";
import { UserRound } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";
import { NAV_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { MobileMenu } from "./mobile-menu";

export type SiteHeaderProps = {
  /** href of the current page, to mark it in the navigation. */
  currentHref?: string;
};

export function SiteHeader({ currentHref = ROUTES.home }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-navy focus:px-4 focus:py-3 focus:font-semibold focus:text-white"
      >
        {NAV_TEXT.skipToContent}
      </a>
      <div className="relative mx-auto flex h-18 w-full max-w-content items-center justify-between gap-6 px-4 md:px-6 lg:px-10">
        <Logo href={ROUTES.home} />

        <nav aria-label={NAV_TEXT.primaryLabel} className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV_TEXT.links.map((link) => {
              const current = link.href === currentHref;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "relative inline-flex min-h-11 items-center rounded-control px-3 text-small font-semibold transition-colors hover:text-green",
                      current
                        ? "text-green after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:rounded-full after:bg-green"
                        : "text-navy",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <ButtonLink
            href={ROUTES.login}
            variant="outline"
            size="md"
            className="rounded-full"
            leadingIcon={<UserRound aria-hidden="true" className="size-4" />}
          >
            {NAV_TEXT.login}
          </ButtonLink>
          <ButtonLink href={ROUTES.signup} variant="primary" size="md" className="rounded-full">
            {NAV_TEXT.signup}
          </ButtonLink>
        </div>

        <MobileMenu />
      </div>
    </header>
  );
}
