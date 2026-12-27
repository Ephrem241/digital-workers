import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Headset, Lock, Mail, MousePointerClick, Phone, SearchX, X } from "lucide-react";
import { ListError } from "@/components/account/list-states";
import { PaymentBadge, TestModeBadge } from "@/components/admin/status-badges";
import { TicketPriorityBadge, TicketStatusBadge } from "@/components/support/badges";
import { Conversation } from "@/components/support/conversation";
import { ReplyForm } from "@/components/support/reply-form";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { can, type AdminAccess } from "@/lib/admin-access";
import { formatDateTime } from "@/lib/admin-dashboard";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import {
  isFinished,
  MONEY_CATEGORIES,
  seenMessageId,
  ticketCode,
  type AdminTicket,
  type ReplyInput,
  type SupportFormState,
  type TicketHandler,
  type TicketPayment,
} from "@/lib/support";
import { cn } from "@/lib/utils";
import { CategoryLabel } from "./category-label";
import { CustomerAvatar } from "./customer-avatar";
import { TicketFocus } from "./open-ticket";
import { AddNote, CategorySelect, LinkPayment, PrioritySelect, StatusSelect, TicketActions, UnlinkPayment } from "./ticket-controls";
import { TICKET_DETAILS_ID } from "./ticket-row-ids";

const t = SUPPORT_TEXT.admin;
const d = t.detail;
type Access = Pick<AdminAccess, "permissions">;

/** Whether the customer's payments are needed, to choose one from. */
export function mayLinkPayment(k: AdminTicket, access: Access): boolean {
  return can(access, "finance") && MONEY_CATEGORIES.includes(k.category) && !k.paymentLinked && k.status !== "closed";
}

/** The right column. `ticket`: undefined when nothing is open, null when it was not found. */
export function TicketDetails({
  ticket: k,
  handlers,
  payments,
  access,
  closeHref,
  send,
}: {
  ticket: AdminTicket | null | "error" | undefined;
  /** null when the list could not be read. */
  handlers: readonly TicketHandler[] | null;
  /** To choose from. null when they could not be read; unused unless `mayLinkPayment`. */
  payments: readonly TicketPayment[] | null;
  access: Access;
  closeHref: string;
  send: (input: ReplyInput) => Promise<SupportFormState>;
}) {
  if (k === undefined) {
    return (
      <Card padding="none" className="flex min-h-80 flex-col items-center justify-center gap-3 px-6 py-14 text-center max-xl:hidden">
        <IconCircle tone="navy" size="lg">
          <MousePointerClick />
        </IconCircle>
        <h2 className="text-h4">{d.chooseTitle}</h2>
        <p className="max-w-xs text-small text-text">{d.chooseText}</p>
      </Card>
    );
  }
  if (k === "error") {
    return (
      <Frame title={d.loadingTitle} closeHref={closeHref}>
        <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />
      </Frame>
    );
  }
  if (k === null) {
    return (
      <Frame title={d.loadingTitle} closeHref={closeHref}>
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <IconCircle tone="navy" size="lg">
            <SearchX />
          </IconCircle>
          <p className="text-h4 text-navy">{d.missingTitle}</p>
          <p className="max-w-xs text-small text-text">{d.missingText}</p>
        </div>
      </Frame>
    );
  }

  const closed = k.status === "closed";
  return (
    // The key starts afresh for each ticket, so no half-written reply goes to another customer.
    <Frame key={k.id} title={d.title(ticketCode(k.id))} badge={<TicketPriorityBadge priority={k.priority} long />} closeHref={closeHref}>
      <TicketFocus id={k.id} />
      <Customer k={k} />
      <div className="flex flex-col gap-4 border-t border-border pt-5">
        <div className="flex flex-col gap-1">
          <span className="text-small text-muted">{d.subject}</span>
          <h3 className="text-body font-bold break-words text-navy">{k.subject}</h3>
        </div>
        <div className="grid gap-4 @min-[20rem]:grid-cols-2">
          {!closed && can(access, "customers") ? <CategorySelect ticket={k} /> : <Fact label={t.category}><CategoryLabel category={k.category} /></Fact>}
          {closed ? <Fact label={t.priority}><TicketPriorityBadge priority={k.priority} /></Fact> : <PrioritySelect ticket={k} />}
          {isFinished(k.status) ? <Fact label={d.status}><TicketStatusBadge status={k.status} view="admin" /></Fact> : <StatusSelect ticket={k} />}
          <Fact label={t.assignee}>{k.assignee ? k.assignee.name || d.unnamedAdmin : t.unassigned}</Fact>
          {k.worker && (
            <Fact label={d.worker}>
              {can(access, "workers") ? (
                <Link href={ROUTES.adminWorker(k.worker.id)} className="inline-flex min-h-11 items-center font-semibold text-green underline underline-offset-4">
                  {k.worker.name}
                </Link>
              ) : (
                k.worker.name
              )}
            </Fact>
          )}
        </div>
        {k.reopenedCount > 0 && <p className="text-small text-text">{d.reopened(k.reopenedCount)}</p>}
      </div>
      <LinkedPayment k={k} payments={payments} access={access} />
      <div className="border-t border-border pt-5">
        <Conversation messages={k.messages} total={k.messageCount} viewer="admin" customerName={k.customer.name} seenId={seenMessageId(k)} headingLevel="h3" />
      </div>
      {closed ? <Alert tone="info">{t.closedNote}</Alert> : <ReplyForm ticketId={k.id} send={send} note={t.replyNote} />}
      <Notes k={k} />
      <TicketActions ticket={k} handlers={handlers} />
    </Frame>
  );
}

function Frame({ title, badge, closeHref, children }: { title: string; badge?: ReactNode; closeHref: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Link href={closeHref} scroll={false} className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-navy hover:text-green-700 xl:hidden">
        <ArrowLeft aria-hidden="true" className="size-5" />
        {d.back}
      </Link>
      <Card padding="none" role="region" aria-labelledby={TICKET_DETAILS_ID} className="@container min-w-0">
        <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2 pr-2 pl-4 sm:pl-5">
          <h2 id={TICKET_DETAILS_ID} tabIndex={-1} className="text-h4 outline-none">
            {title}
          </h2>
          {badge}
          <Link
            href={closeHref}
            scroll={false}
            aria-label={d.close}
            className="ml-auto inline-flex size-11 items-center justify-center rounded-full text-navy hover:bg-surface-muted max-xl:hidden"
          >
            <X aria-hidden="true" className="size-5" />
          </Link>
        </div>
        <div className="flex flex-col gap-5 p-4 sm:p-5">{children}</div>
      </Card>
    </div>
  );
}

function Customer({ k }: { k: AdminTicket }) {
  const c = k.customer;
  return (
    <div className="flex items-start gap-4">
      <CustomerAvatar name={c.name} image={c.image} className="size-14 text-body sm:size-16" />
      <div className="flex min-w-0 flex-col gap-1.5 text-small text-text">
        <p className="text-body font-bold break-words text-navy">{c.name || SUPPORT_TEXT.removedAccount}</p>
        {c.email && <Line icon={<Mail />}>{c.email}</Line>}
        {c.phone && <Line icon={<Phone />}>{c.phone}</Line>}
        <Line icon={<CalendarDays />}>
          <time dateTime={k.createdAt}>{formatDateTime(k.createdAt)}</time>
        </Line>
        {k.openedBy && <Line icon={<Headset />}>{d.openedBy(k.openedBy)}</Line>}
        {c.id && (
          <Link href={ROUTES.adminCustomer(c.id)} className="inline-flex min-h-11 items-center self-start font-semibold text-green underline underline-offset-4">
            {d.viewCustomer}
          </Link>
        )}
      </div>
    </div>
  );
}

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2">
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-navy [&_svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 break-all">{children}</span>
    </p>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-small font-medium text-text">{label}</span>
      <span className="flex min-h-11 items-center font-semibold break-words text-navy">{children}</span>
    </div>
  );
}

/** Only for money tickets. Checks and refunds stay on the transaction page. */
function LinkedPayment({ k, payments, access }: { k: AdminTicket; payments: readonly TicketPayment[] | null; access: Access }) {
  const p = t.payment;
  if (!MONEY_CATEGORIES.includes(k.category) && !k.paymentLinked) return null;
  const finance = can(access, "finance");
  if (!finance && !k.paymentLinked) return null;
  const x = k.payment;
  return (
    <section aria-labelledby="linked-payment" className="flex flex-col gap-3 rounded-control border border-border bg-surface-muted p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="linked-payment" className="text-body font-bold text-navy">
          {p.title}
        </h3>
        {x && <PaymentBadge status={x.status} />}
        {x?.test && <TestModeBadge />}
      </div>
      {!finance ? (
        <p className="text-small text-text">{p.linkedOnly}</p>
      ) : x ? (
        <>
          <dl className="grid gap-x-4 gap-y-2 text-small @min-[20rem]:grid-cols-2">
            <Pair label={p.amount}>{formatEtb(x.amountSantim)}</Pair>
            <Pair label={p.date}>{formatDateTime(x.createdAt)}</Pair>
            {x.workerName && <Pair label={p.worker}>{x.workerName}</Pair>}
            {x.reference && <Pair label={p.reference}>{x.reference}</Pair>}
            <Pair label={p.access}>{x.hasContact ? p.hasAccess : p.noAccess}</Pair>
          </dl>
          {x.refundedAt && <p className="text-small text-text">{p.refundedOn(formatDateTime(x.refundedAt))}</p>}
          {x.issue && <Alert tone="warning">{ADMIN_TEXT.payments.issues[x.issue] ?? ADMIN_TEXT.payments.issueUnknown}</Alert>}
          <p className="text-small text-text">{p.refundNote}</p>
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href={ROUTES.adminPayment(x.id)} variant="outline" size="sm" trailingIcon={<ArrowRight aria-hidden="true" />}>
              {p.view}
            </ButtonLink>
            {k.status !== "closed" && <UnlinkPayment ticketId={k.id} />}
          </div>
        </>
      ) : !mayLinkPayment(k, access) ? (
        <p className="text-small text-text">{p.none}</p>
      ) : payments === null ? (
        <p className="text-small text-text">{p.loadFailed}</p>
      ) : payments.length === 0 ? (
        <p className="text-small text-text">{p.noPayments}</p>
      ) : (
        <LinkPayment
          ticketId={k.id}
          options={payments.map((o) => ({
            value: o.id,
            label: p.option(formatDateTime(o.createdAt), formatEtb(o.amountSantim), o.workerName ?? "–", ADMIN_TEXT.paymentStatuses[o.status] ?? o.status),
          }))}
        />
      )}
    </section>
  );
}

function Pair({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-text">{label}</dt>
      <dd className="font-semibold break-words text-navy">{children}</dd>
    </div>
  );
}

function Notes({ k }: { k: AdminTicket }) {
  const n = t.notes;
  return (
    <section aria-labelledby="ticket-notes" className="flex flex-col gap-3 rounded-control border border-warning bg-warning-50 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Lock aria-hidden="true" className="size-4 text-navy" />
        <h3 id="ticket-notes" className="text-body font-bold text-navy">
          {n.title}
        </h3>
        <span className="text-caption text-text">{n.private}</span>
        {k.status !== "closed" && (
          <span className="ml-auto">
            <AddNote ticketId={k.id} />
          </span>
        )}
      </div>
      {k.notes.length === 0 ? (
        <p className="text-small text-text">{n.none}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {k.notes.map((note) => (
            <li key={note.id} className="flex flex-col gap-1 text-small text-text">
              <p className="flex flex-wrap gap-x-2 text-caption">
                <span className="font-semibold text-navy">{note.author ?? d.unnamedAdmin}</span>
                <time dateTime={note.createdAt}>{formatDateTime(note.createdAt)}</time>
              </p>
              <p className="break-words whitespace-pre-wrap">{note.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Hidden below 1280px unless a ticket is open: the list has the place then. */
export function TicketDetailsSkeleton({ open = false }: { open?: boolean }) {
  return (
    <div
      role="status"
      aria-label={ADMIN_TEXT.loading}
      className={cn("h-160 animate-pulse rounded-card border border-border bg-surface motion-reduce:animate-none", !open && "max-xl:hidden")}
    />
  );
}
