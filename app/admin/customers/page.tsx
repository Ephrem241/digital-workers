import type { Metadata } from "next";
import { Suspense } from "react";
import { UserRound } from "lucide-react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { CustomerFilters } from "@/components/admin/customer-filters";
import { CustomerList } from "@/components/admin/customer-list";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import { pageFromParam } from "@/lib/account";
import { searchFromParam } from "@/lib/admin";
import { customerStatusFromParam, type CustomerStatusFilter } from "@/lib/admin-customers";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { listAdminCustomers } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.customers.title };

type SearchParams = Record<string, string | string[] | undefined>;

export default function AdminCustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = ADMIN_TEXT.customers;
  return (
    <>
      <div className="flex max-w-2xl flex-col gap-2">
        <h1 className="text-h2">{t.title}</h1>
        <p className="text-muted">{t.text}</p>
      </div>
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={4} /></div>}>
        {searchParams.then((sp) => (
          <CustomersContent
            page={pageFromParam(sp.page)}
            search={searchFromParam(sp.q)}
            status={customerStatusFromParam(sp.status)}
          />
        ))}
      </Suspense>
    </>
  );
}

function hrefFor(params: { page: number; search: string; status: CustomerStatusFilter | null }) {
  const q = new URLSearchParams();
  if (params.search) q.set("q", params.search);
  if (params.status) q.set("status", params.status);
  if (params.page > 1) q.set("page", String(params.page));
  const s = q.toString();
  return s ? `${ROUTES.adminCustomers}?${s}` : ROUTES.adminCustomers;
}

async function CustomersContent(props: { page: number; search: string; status: CustomerStatusFilter | null }) {
  const t = ADMIN_TEXT.customers;
  const result = await listAdminCustomers(props);
  if (!result) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;

  const filtered = Boolean(props.search || props.status);

  return (
    <div className="flex flex-col gap-6">
      <CustomerFilters search={props.search} status={props.status} />
      {result.total === 0 ? (
        <Card className="flex flex-col items-start gap-4">
          <IconCircle tone="navy">
            <UserRound />
          </IconCircle>
          <div className="flex flex-col gap-1">
            <p className="text-h4 text-navy">{filtered ? t.noMatchTitle : t.emptyTitle}</p>
            <p className="text-muted">{filtered ? t.noMatchText : t.emptyText}</p>
          </div>
        </Card>
      ) : (
        <>
          <p className="text-small text-muted" aria-live="polite">
            {t.count(result.total)} · Page {result.page} of {result.totalPages}
          </p>
          <CustomerList customers={result.items} />
          <Pagination
            currentPage={result.page}
            totalPages={result.totalPages}
            hrefForPage={(page) => hrefFor({ ...props, page })}
          />
        </>
      )}
    </div>
  );
}
