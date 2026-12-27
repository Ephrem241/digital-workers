import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { NewTicketButton, SupportFigures, SupportFiguresSkeleton, SupportHeading, SupportWorkspace } from "@/components/admin/support/support-frame";
import { mayLinkPayment, TicketDetails, TicketDetailsSkeleton } from "@/components/admin/support/ticket-details";
import { TicketList, TicketListSkeleton } from "@/components/admin/support/ticket-list";
import { LiveRefresh } from "@/components/live/live-refresh";
import { MarkRead } from "@/components/support/mark-read";
import { pageFromParam } from "@/lib/account";
import { can, type AdminAccess } from "@/lib/admin-access";
import { ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { getSupportOverview, getTicket, listTicketHandlers, listTicketPayments, listTickets, requireSupport } from "@/lib/services/admin-support";
import { markTicketRead, replyToTicket } from "@/lib/services/admin-support-actions";
import { readTicketFilters, ticketIdFromParam, ticketsHref, type TicketFilters } from "@/lib/support";

export const metadata: Metadata = { title: SUPPORT_TEXT.admin.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
type View = { filters: TicketFilters; page: number; openId: number | null; access: AdminAccess };

const path = ROUTES.adminSupport;

/**
 * Support tickets (spec 0019). `customers` handles all of them, `finance` only
 * the money ones; the database decides per ticket. The figures, the list and
 * the details load apart, so one can fail while the others still work.
 */
export default function AdminSupportPage({ searchParams }: Props) {
  return (
    <>
      <SupportHeading
        mayCreate={
          <Suspense fallback={null}>
            <NewTicket />
          </Suspense>
        }
      />
      <Suspense fallback={<SupportFiguresSkeleton />}>
        <Figures />
      </Suspense>
      <Suspense fallback={<SupportWorkspace open={false} list={<TicketListSkeleton />} details={<TicketDetailsSkeleton />} />}>
        <Workspace searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function NewTicket() {
  const { access } = await requireSupport();
  return can(access, "customers") && <NewTicketButton />;
}

async function Figures() {
  return <SupportFigures overview={await getSupportOverview()} path={path} />;
}

async function Workspace({ searchParams }: Props) {
  const [sp, { access }] = await Promise.all([searchParams, requireSupport()]);
  const view: View = { filters: readTicketFilters(sp), page: pageFromParam(sp.page), openId: ticketIdFromParam(sp.ticket), access };
  return (
    <>
      <LiveRefresh topic="support-admin" />
      <SupportWorkspace
        open={view.openId !== null}
        list={
          <Suspense fallback={<TicketListSkeleton />}>
            <List {...view} />
          </Suspense>
        }
        details={
          <Suspense key={view.openId} fallback={<TicketDetailsSkeleton open={view.openId !== null} />}>
            <Details {...view} />
          </Suspense>
        }
      />
    </>
  );
}

async function List({ filters, page, openId, access }: View) {
  const [result, overview] = await Promise.all([listTickets(filters, page), getSupportOverview()]);
  // Past the last page, for example after closing the only one on it.
  if (result?.total === 0 && page > 1) redirect(ticketsHref(path, filters, { ticket: openId }));
  return <TicketList result={result} overview={overview} filters={filters} page={page} openId={openId} access={access} path={path} />;
}

async function Details({ filters, page, openId, access }: View) {
  const ticket = openId === null ? undefined : await getTicket(openId);
  const found = ticket && ticket !== "error" ? ticket : null;
  const [handlers, payments] = found
    ? await Promise.all([
        found.status === "closed" ? null : listTicketHandlers(found.id),
        mayLinkPayment(found, access) ? listTicketPayments(found.id) : null,
      ])
    : [null, null];
  return (
    <>
      {found && <MarkRead ticketId={found.id} upTo={found.messages.at(-1)?.id ?? 0} mark={markTicketRead} />}
      <TicketDetails ticket={ticket} handlers={handlers} payments={payments} access={access} closeHref={ticketsHref(path, filters, { page })} send={replyToTicket} />
    </>
  );
}
