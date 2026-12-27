import Link from "next/link";
import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Clock, Headset, Plus, Ticket } from "lucide-react";
import { ListError } from "@/components/account/list-states";
import { ButtonLink } from "@/components/ui/button";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { NO_TICKET_FILTERS, ticketsHref, TICKETS_MAX_TOTAL, type SupportOverview, type TicketFilters } from "@/lib/support";
import { cn } from "@/lib/utils";

const t = SUPPORT_TEXT.admin;
const f = t.figures;
const grid = "grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4";
const whole = (n: number) => (n >= TICKETS_MAX_TOTAL ? "10,000+" : n.toLocaleString("en-US"));

export function SupportHeading({ mayCreate }: { mayCreate: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-5">
        <Headset aria-hidden="true" className="size-14 shrink-0 text-green max-lg:hidden" />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-h2">{t.title}</h1>
          <p className="text-text">{t.text}</p>
        </div>
      </div>
      {mayCreate}
    </div>
  );
}

/** Needs `customers`: opening a ticket starts from the customer list. */
export function NewTicketButton() {
  return (
    <ButtonLink href={ROUTES.adminNewTicket} size="md" leadingIcon={<Plus aria-hidden="true" />} className="shrink-0 sm:self-center">
      {t.newTicket}
    </ButtonLink>
  );
}

/** Each figure opens the list with the same tickets. */
export function SupportFigures({ overview: o, path }: { overview: SupportOverview | null; path: string }) {
  if (!o) return <ListError title={f.error} text={ADMIN_TEXT.errors.loadText} />;
  const to = (filters: Partial<TicketFilters>) => ticketsHref(path, { ...NO_TICKET_FILTERS, ...filters });
  return (
    <ul aria-label={f.label} className={grid}>
      <Figure icon={<Ticket />} iconClass="bg-info-50 text-info" value={o.total} label={f.total} href={to({})} note={<Change percent={o.createdChange} />} />
      <Figure
        icon={<CircleCheck />} iconClass="bg-green-50 text-success" value={o.finished} label={f.resolved} href={to({ state: "finished" })}
        note={<Change percent={o.finishedChange} />}
      />
      <Figure icon={<Clock />} iconClass="bg-warning-50 text-warning" value={o.open} label={f.open} href={to({ state: "open" })} />
      <Figure
        icon={<CircleAlert />} iconClass="bg-error-50 text-error" value={o.high} label={f.high}
        href={to({ state: "unfinished", priority: "high" })} note={f.highNote}
      />
    </ul>
  );
}

function Change({ percent }: { percent: number | null }) {
  if (percent === null) return null;
  const words = percent > 0 ? f.up(percent) : percent < 0 ? f.down(-percent) : f.same;
  return (
    <>
      {words} <span aria-hidden="true">{f.periodShort}</span>
      <span className="sr-only">{f.period}</span>
    </>
  );
}

function Figure({ icon, iconClass, value, label, note, href }: { icon: ReactNode; iconClass: string; value: number; label: string; note?: ReactNode; href: string }) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        className="flex h-full min-w-0 items-center gap-3 rounded-card border border-border bg-surface px-3 py-3 shadow-sm transition-colors hover:border-green sm:gap-4 sm:px-5 sm:py-4"
      >
        <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-full sm:size-14 [&_svg]:size-5 sm:[&_svg]:size-7", iconClass)}>
          {icon}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-h3 font-bold text-navy tabular-nums">{whole(value)}</span>
          <span className="text-small text-text">{label}</span>
          {note && <span className="text-caption text-text">{note}</span>}
        </span>
      </Link>
    </li>
  );
}

export function SupportFiguresSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className={cn(grid, "animate-pulse motion-reduce:animate-none")}>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-27 rounded-card bg-surface" />
      ))}
    </div>
  );
}

/** The list beside the details; below 1280px an open ticket takes the list's place. */
export function SupportWorkspace({ open, list, details }: { open: boolean; list: ReactNode; details: ReactNode }) {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
      <div className={cn("min-w-0", open && "max-xl:hidden")}>{list}</div>
      <div className="min-w-0">{details}</div>
    </div>
  );
}
