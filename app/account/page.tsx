import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BrowseBanner } from "@/components/account/browse-banner";
import {
  CONTACTS_SECTION,
  ContactsPreview,
  FAVORITES_SECTION,
  FavoritesPreview,
  PURCHASES_SECTION,
  PurchasesPreview,
} from "@/components/account/dashboard-previews";
import { DashboardSection, SectionSkeleton } from "@/components/account/dashboard-section";
import { DashboardStats, DashboardStatsSkeleton } from "@/components/account/dashboard-stats";
import { HelpCard } from "@/components/account/help-card";
import { AccountPageHeading } from "@/components/account/page-heading";
import { greetingName, pageFromParam } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/services/auth";

export const metadata: Metadata = { title: ACCOUNT_TEXT.overview.title, robots: { index: false } };

/**
 * The customer dashboard overview (spec 0007). The frame and section
 * headings render at once; every figure and list streams in its own
 * <Suspense>, read live for this customer and never cached.
 */
export default function AccountOverviewPage({ searchParams }: PageProps<"/account">) {
  const o = ACCOUNT_TEXT.overview;
  return (
    <>
      {/* Old links: /account?page=N was the contacts list. */}
      <Suspense fallback={null}>
        {searchParams.then((sp) => (
          <LegacyContactsRedirect page={sp.page} />
        ))}
      </Suspense>

      <AccountPageHeading
        title={
          <Suspense fallback={o.welcome("")}>
            <Welcome />
          </Suspense>
        }
        text={o.intro}
      />

      <div className="flex flex-col gap-6">
        <Suspense fallback={<DashboardStatsSkeleton />}>
          <DashboardStats />
        </Suspense>

        <BrowseBanner />

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Suspense
            fallback={
              <DashboardSection {...CONTACTS_SECTION}>
                <SectionSkeleton />
              </DashboardSection>
            }
          >
            <ContactsPreview />
          </Suspense>
          <Suspense
            fallback={
              <DashboardSection {...FAVORITES_SECTION}>
                <SectionSkeleton rows={1} className="[&>div]:h-64" />
              </DashboardSection>
            }
          >
            <FavoritesPreview />
          </Suspense>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <Suspense
            fallback={
              <DashboardSection {...PURCHASES_SECTION}>
                <SectionSkeleton rows={2} />
              </DashboardSection>
            }
          >
            <PurchasesPreview />
          </Suspense>
          <HelpCard />
        </div>
      </div>
    </>
  );
}

async function Welcome() {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.loginThen(ROUTES.account));
  return <>{ACCOUNT_TEXT.overview.welcome(greetingName(user.fullName))} <span aria-hidden="true">👋</span></>;
}

function LegacyContactsRedirect({ page }: { page: string | string[] | undefined }) {
  if (page === undefined) return null;
  redirect(ROUTES.accountPage(ROUTES.accountContacts, pageFromParam(page)));
}
