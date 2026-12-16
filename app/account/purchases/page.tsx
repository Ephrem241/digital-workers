import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { History } from "lucide-react";
import { EmptyList, ListError, ListSkeleton } from "@/components/account/list-states";
import { AccountPageHeading } from "@/components/account/page-heading";
import { PurchaseHistory } from "@/components/account/purchase-history";
import { Pagination } from "@/components/ui/pagination";
import { pageFromParam } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { listMyPurchases } from "@/lib/services/account";

export const metadata: Metadata = { title: ACCOUNT_TEXT.nav.purchases, robots: { index: false } };

export default function PurchasesPage({ searchParams }: PageProps<"/account/purchases">) {
  return (
    <>
      <AccountPageHeading title={ACCOUNT_TEXT.nav.purchases} text={ACCOUNT_TEXT.purchases.text} />
      <Suspense
        fallback={
          <div aria-busy="true" aria-label={ACCOUNT_TEXT.nav.purchases}>
            <ListSkeleton rows={4} />
          </div>
        }
      >
        {searchParams.then((sp) => (
          <PurchasesContent page={pageFromParam(sp.page)} />
        ))}
      </Suspense>
    </>
  );
}

async function PurchasesContent({ page }: { page: number }) {
  const result = await listMyPurchases(page);
  const t = ACCOUNT_TEXT.purchases;

  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountPurchases));
  if (result.kind !== "ok") return <ListError />;
  if (result.page.total === 0) {
    return <EmptyList icon={<History aria-hidden="true" />} title={t.emptyTitle} text={t.emptyText} />;
  }

  return (
    <div className="flex flex-col gap-6">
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
