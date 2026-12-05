import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { Container } from "@/components/ui/container";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { AccountNav, type AccountSection } from "./account-nav";

/**
 * Page frame for the customer dashboard: site header, the "My account" label,
 * section links and the page content. Static, so it renders before the
 * per-customer content streams in.
 */
export function AccountFrame({
  section,
  heading,
  children,
}: {
  section: AccountSection;
  /** The page's h1. Usually streams in with the customer's name. */
  heading: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader currentHref={ROUTES.account} />
      <main id="main" className="flex-1 py-10 sm:py-14">
        <Container>
          <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-2">
              <p className="text-small font-semibold tracking-wide text-green-700 uppercase">
                {ACCOUNT_TEXT.title}
              </p>
              {heading}
            </div>
            <AccountNav current={section} />
            {children}
          </div>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
