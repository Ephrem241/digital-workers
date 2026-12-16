import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Lock } from "lucide-react";
import { EmptyList, ListError, ListSkeleton } from "@/components/account/list-states";
import { AccountPageHeading } from "@/components/account/page-heading";
import { UnlockedContactList } from "@/components/account/unlocked-contact-list";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { pageFromParam } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { listMyContacts } from "@/lib/services/account";

export const metadata: Metadata = { title: ACCOUNT_TEXT.nav.contacts, robots: { index: false } };

export default function ContactsPage({ searchParams }: PageProps<"/account/contacts">) {
  const t = ACCOUNT_TEXT.contacts;
  return (
    <>
      <AccountPageHeading title={ACCOUNT_TEXT.nav.contacts} text={t.intro} />
      <Suspense
        fallback={
          <div aria-busy="true" aria-label={ACCOUNT_TEXT.nav.contacts}>
            <ListSkeleton rows={3} />
          </div>
        }
      >
        {searchParams.then((sp) => (
          <ContactsContent page={pageFromParam(sp.page)} />
        ))}
      </Suspense>
    </>
  );
}

async function ContactsContent({ page }: { page: number }) {
  const result = await listMyContacts(page);
  const t = ACCOUNT_TEXT.contacts;

  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountContacts));
  if (result.kind === "rate-limited") return <ListError title={t.rateLimitedTitle} text={t.rateLimitedText} />;
  if (result.kind === "error") return <ListError />;
  if (result.page.total === 0) {
    return <EmptyList icon={<Lock aria-hidden="true" />} title={t.emptyTitle} text={t.emptyText} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-small text-muted">
        {t.count(result.page.total)} · Page {result.page.page} of {result.page.totalPages}
      </p>
      <Card padding="md">
        <UnlockedContactList contacts={result.page.items} showNumber />
      </Card>
      {result.page.totalPages > 1 && (
        <Pagination
          currentPage={result.page.page}
          totalPages={result.page.totalPages}
          hrefForPage={(p) => ROUTES.accountPage(ROUTES.accountContacts, p)}
        />
      )}
    </div>
  );
}
