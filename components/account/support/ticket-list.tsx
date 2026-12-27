import Link from "next/link";
import { CalendarDays, ChevronRight, Headset } from "lucide-react";
import { TicketStatusBadge } from "@/components/support/badges";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { formatDateTime } from "@/lib/admin-dashboard";
import { ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { ticketCode, type MyTicket } from "@/lib/support";
import { cn } from "@/lib/utils";

const t = SUPPORT_TEXT.customer.list;

/** The customer's tickets, newest first. */
export function MyTicketList({ tickets }: { tickets: readonly MyTicket[] }) {
  if (tickets.length === 0) {
    return (
      <Card className="flex flex-col items-start gap-4">
        <IconCircle tone="navy">
          <Headset />
        </IconCircle>
        <div className="flex flex-col gap-1">
          <p className="text-h4 text-navy">{t.emptyTitle}</p>
          <p className="text-small text-text">{t.emptyText}</p>
        </div>
      </Card>
    );
  }
  return (
    <ul className="flex flex-col gap-4">
      {tickets.map((ticket) => {
        const code = ticketCode(ticket.id);
        return (
          <li key={ticket.id}>
            <Card padding="md" className="flex flex-col gap-4">
              <div className="flex items-start gap-4">
                <IconCircle size="lg" className="max-[22rem]:hidden">
                  <Headset />
                </IconCircle>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                    <p className="font-bold text-navy">{code}</p>
                    <TicketStatusBadge status={ticket.status} view="customer" />
                  </div>
                  <p className={cn("text-small break-words text-text", ticket.unread && "font-bold text-navy")}>{ticket.subject}</p>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays aria-hidden="true" className="size-4 text-navy" />
                      <time dateTime={ticket.createdAt}>{formatDateTime(ticket.createdAt)}</time>
                    </span>
                    {ticket.unread && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-green-700">
                        <span aria-hidden="true" className="size-2 rounded-full bg-green" />
                        {t.unread}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <Link
                href={ROUTES.accountTicket(ticket.id)}
                aria-label={t.viewOf(code)}
                className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-border bg-surface-muted px-4 text-small font-semibold text-navy transition-colors hover:border-green hover:bg-green-50"
              >
                {t.view}
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
