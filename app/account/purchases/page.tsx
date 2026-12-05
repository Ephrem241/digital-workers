import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountFrame } from "@/components/account/account-frame";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { PurchaseHistory } from "@/components/account/purchase-history";
import { Pagination } from "@/components/ui/pagination";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/services/auth";
import { listMyPurchases } from "@/lib/services/account";

export const metadata: Metadata = { title: ACCOUNT_TEXT.purchases.title, robots: { index: false } };

export default function PurchasesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <AccountFrame section="purchases" heading={<Suspense fallback={<h1 className="text-h2">Loading…</h1>}><Greeting /></Suspense>}>
      <Suspense fallback={<PurchasesSkeleton />}>
        {searchParams.then((sp) => (
          <PurchasesContent page={parsePage(sp.page)} />
        ))}
      </Suspense>
    </AccountFrame>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.loginThen(ROUTES.accountPurchases));
  return <h1 className="text-h2">{ACCOUNT_TEXT.greeting(user.fullName)}</h1>;
}

async function PurchasesContent({ page }: { page: number }) {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.loginThen(ROUTES.accountPurchases));

  const result = await listMyPurchases(page);

  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountPurchases));
  if (result.kind === "rate-limited") return <ListError />;
  if (result.kind === "error") return <ListError />;
  if (result.page.total === 0) return <EmptyPurchases />;

  const t = ACCOUNT_TEXT.purchases;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted">{t.text}</p>
      <p className="text-small text-muted">
        {t.count(result.page.total)} · Page {result.page.page} of {result.page.totalPages}
      </p>
      <PurchaseHistory purchases={result.page.items} />
      {result.page.totalPages > 1 && (
        <Pagination
          currentPage={result.page.page}
          totalPages={result.page.totalPages}
          hrefForPage={(p) => ROUTES.accountPage(ROUTES.accountPurchases, p)}
        />
      )}
    </div>
  );
}

function EmptyPurchases() {
  const t = ACCOUNT_TEXT.purchases;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-h4 text-navy">{t.emptyTitle}</p>
      <p className="text-muted">{t.emptyText}</p>
    </div>
  );
}

function PurchasesSkeleton() {
  return (
    <div aria-busy="true" aria-label={ACCOUNT_TEXT.purchases.title}>
      <ListSkeleton rows={4} />
    </div>
  );
}

function parsePage(raw: unknown): number {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return 1;
  const n = Number(raw);
  return n >= 1 ? Math.min(n, 5000) : 1;
}
