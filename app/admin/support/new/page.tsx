import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/account/list-states";
import { BackToSupport } from "@/components/admin/back-link";
import { CreateTicketView } from "@/components/admin/support/create-view";
import { isCustomerId } from "@/lib/admin-customers";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { getAdminCustomer, listAdminCustomers, requireAdmin } from "@/lib/services/admin";

const t = SUPPORT_TEXT.admin.create;

export const metadata: Metadata = { title: t.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Open a ticket for a customer, for example after a phone call (spec 0019). Needs `customers`. */
export default function NewTicketPage({ searchParams }: Props) {
  return (
    <div className="flex w-full max-w-3xl flex-col gap-6">
      <BackToSupport />
      <div className="flex flex-col gap-1">
        <h1 className="text-h2">{t.title}</h1>
        <p className="text-text">{t.text}</p>
      </div>
      <Suspense
        fallback={
          <div aria-busy="true" aria-label={ADMIN_TEXT.loading}>
            <ListSkeleton rows={2} />
          </div>
        }
      >
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: Props) {
  const [{ q, customer: id }] = await Promise.all([searchParams, requireAdmin(ROUTES.adminNewTicket, "customers")]);
  const search = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const customer = id === undefined ? null : isCustomerId(id) ? ((await getAdminCustomer(id)) ?? "missing") : "missing";
  const list = search && !id ? await listAdminCustomers({ page: 1, search, status: null }) : undefined;
  return (
    <CreateTicketView
      // Nobody can read a ticket in a deleted account.
      customer={customer && typeof customer === "object" && customer.deletedAt ? "missing" : customer}
      search={search}
      found={list && { items: list.items.filter((c) => !c.deletedAt), total: list.total }}
      path={ROUTES.adminNewTicket}
    />
  );
}
