import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountFrame } from "@/components/account/account-frame";
import { UnlockedContactList } from "@/components/account/unlocked-contact-list";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { Pagination } from "@/components/ui/pagination";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/services/auth";
import { listMyContacts } from "@/lib/services/account";

export const metadata: Metadata = { title: ACCOUNT_TEXT.contacts.title, robots: { index: false } };

export default function ContactsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <AccountFrame section="contacts" heading={<Suspense fallback={<h1 className="text-h2">Loading…</h1>}><Greeting /></Suspense>}>
      <Suspense fallback={<ContactsSkeleton />}>
        {searchParams.then((sp) => (
          <ContactsContent page={parsePage(sp.page)} />
        ))}
      </Suspense>
    </AccountFrame>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.loginThen(ROUTES.account));
  return <h1 className="text-h2">{ACCOUNT_TEXT.greeting(user.fullName)}</h1>;
}

async function ContactsContent({ page }: { page: number }) {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.loginThen(ROUTES.account));

  const result = await listMyContacts(page);

  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.account));
  if (result.kind === "rate-limited") {
    return <ListError title={ACCOUNT_TEXT.contacts.rateLimitedTitle} text={ACCOUNT_TEXT.contacts.rateLimitedText} />;
  }
  if (result.kind === "error") return <ListError />;
  if (result.page.total === 0) return <EmptyContacts />;

  const t = ACCOUNT_TEXT.contacts;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-small text-muted">
        {t.count(result.page.total)} · Page {result.page.page} of {result.page.totalPages}
      </p>
      <UnlockedContactList contacts={result.page.items} />
      {result.page.totalPages > 1 && (
        <Pagination
          currentPage={result.page.page}
          totalPages={result.page.totalPages}
          hrefForPage={(p) => ROUTES.accountPage(ROUTES.account, p)}
        />
      )}
    </div>
  );
}

function EmptyContacts() {
  const t = ACCOUNT_TEXT.contacts;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-h4 text-navy">{t.emptyTitle}</p>
      <p className="text-muted">{t.emptyText}</p>
    </div>
  );
}

function ContactsSkeleton() {
  return (
    <div aria-busy="true" aria-label={ACCOUNT_TEXT.contacts.title}>
      <ListSkeleton rows={3} />
    </div>
  );
}

function parsePage(raw: unknown): number {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return 1;
  const n = Number(raw);
  return n >= 1 ? Math.min(n, 5000) : 1;
}
