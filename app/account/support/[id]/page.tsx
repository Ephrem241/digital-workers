import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { MyTicketView } from "@/components/account/support/ticket-view";
import { FormAlert } from "@/components/forms/form-alert";
import { LiveRefresh } from "@/components/live/live-refresh";
import { MarkRead } from "@/components/support/mark-read";
import { ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { getMyTicket } from "@/lib/services/support";
import { markMyTicketRead, replyToMyTicket } from "@/lib/services/support-actions";
import { ticketCode, ticketIdFromParam } from "@/lib/support";

const t = SUPPORT_TEXT.customer.detail;

export const metadata: Metadata = { title: t.title, robots: { index: false } };

export default function TicketPage({ params, searchParams }: PageProps<"/account/support/[id]">) {
  return (
    <>
      <Link href={ROUTES.accountSupport} className="mb-2 inline-flex min-h-11 items-center gap-2 text-small font-semibold text-green-700 hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t.back}
      </Link>
      <Suspense
        fallback={
          <div aria-busy="true" aria-label={t.title}>
            <ListSkeleton rows={2} />
          </div>
        }
      >
        {Promise.all([params, searchParams]).then(([{ id }, { sent }]) => (
          <Ticket id={ticketIdFromParam(id)} sent={sent === "1"} />
        ))}
      </Suspense>
    </>
  );
}

async function Ticket({ id, sent }: { id: number | null; sent: boolean }) {
  const result = await getMyTicket(id);
  if (result.kind === "signed-out") redirect(ROUTES.loginThen(id ? ROUTES.accountTicket(id) : ROUTES.accountSupport));
  // Unknown and someone else's ticket look the same.
  if (result.kind === "not-found") notFound();
  if (result.kind !== "ok") return <ListError />;
  const { ticket } = result;
  return (
    <div className="flex flex-col gap-6">
      <LiveRefresh topic="support-customer" />
      <MarkRead ticketId={ticket.id} upTo={ticket.messages.at(-1)?.id ?? 0} mark={markMyTicketRead} />
      <div className="flex flex-col gap-1">
        <p className="font-semibold text-green-700">{ticketCode(ticket.id)}</p>
        <h1 className="text-h2 break-words">{ticket.subject}</h1>
      </div>
      {sent && ticket.messages.length === 1 && <FormAlert tone="success" title={SUPPORT_TEXT.customer.form.sent} />}
      <MyTicketView key={ticket.id} ticket={ticket} send={replyToMyTicket} />
    </div>
  );
}
