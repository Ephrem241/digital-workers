import Link from "next/link";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { TicketStatusBadge } from "@/components/support/badges";
import { Conversation } from "@/components/support/conversation";
import { ReplyForm } from "@/components/support/reply-form";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatAccountDate } from "@/lib/account";
import { formatDateTime } from "@/lib/admin-dashboard";
import { ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import type { MyTicketDetail, ReplyInput, SupportFormState } from "@/lib/support";

const t = SUPPORT_TEXT.customer.detail;

/** One of the customer's tickets. Nothing here comes from a note, and no admin is named. */
export function MyTicketView({ ticket: k, send }: { ticket: MyTicketDetail; send: (input: ReplyInput) => Promise<SupportFormState> }) {
  const resolved = k.status === "resolved" && k.canReply && k.replyUntil;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card className="flex min-w-0 flex-col gap-6 max-lg:order-2">
        <Conversation messages={k.messages} total={k.messageCount} viewer="customer" />
        <div className="border-t border-border pt-5">
          {k.canReply ? (
            <ReplyForm ticketId={k.id} send={send} />
          ) : (
            <div className="flex flex-col items-start gap-4">
              <p className="text-text">{t.closed}</p>
              <ButtonLink href={ROUTES.accountSupport} size="md" leadingIcon={<Plus aria-hidden="true" />}>
                {t.newTicket}
              </ButtonLink>
            </div>
          )}
        </div>
      </Card>
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col items-start gap-2">
          <TicketStatusBadge status={k.status} view="customer" />
          <p className="text-small text-text">{resolved ? t.resolvedUntil(formatAccountDate(resolved)) : SUPPORT_TEXT.customer.statusText[k.status]}</p>
        </div>
        <dl className="flex flex-col gap-3 border-t border-border pt-4">
          <Fact label={t.category}>{SUPPORT_TEXT.categories[k.category]}</Fact>
          <Fact label={t.created}>
            <time dateTime={k.createdAt}>{formatDateTime(k.createdAt)}</time>
          </Fact>
          {k.workerName && <Fact label={t.worker}>{k.workerName}</Fact>}
          {k.paymentId && (
            <Fact label={t.payment}>
              <Link href={ROUTES.accountPurchase(k.paymentId)} className="inline-flex min-h-11 items-center font-semibold text-green underline underline-offset-4">
                {t.viewPayment}
              </Link>
            </Fact>
          )}
        </dl>
        {k.bySupport && <p className="text-small text-text">{t.bySupport}</p>}
      </Card>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-small text-muted">{label}</dt>
      <dd className="break-words text-navy">{children}</dd>
    </div>
  );
}
