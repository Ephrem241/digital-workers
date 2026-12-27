import Link from "next/link";
import { TicketX } from "lucide-react";
import { ListError } from "@/components/account/list-states";
import { TicketPriorityBadge, TicketStatusBadge } from "@/components/support/badges";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import { formatAccountDate, type Page } from "@/lib/account";
import type { AdminAccess } from "@/lib/admin-access";
import { formatDateTime } from "@/lib/admin-dashboard";
import { ADMIN_TEXT, SUPPORT_TEXT } from "@/lib/constants";
import {
  handledCategories,
  isNarrowed,
  NO_TICKET_FILTERS,
  ticketCode,
  ticketsHref,
  ticketTabs,
  TICKETS_PAGE_SIZE,
  type SupportOverview,
  type TicketFilters,
  type TicketListItem,
} from "@/lib/support";
import { cn } from "@/lib/utils";
import { CategoryLabel } from "./category-label";
import { CustomerAvatar } from "./customer-avatar";
import { TicketFilterBar } from "./ticket-filters";
import { TICKET_LIST_ID } from "./ticket-row-ids";

const t = SUPPORT_TEXT.admin;

export function TicketList({
  result,
  overview,
  filters,
  page,
  openId,
  access,
  path,
}: {
  /** null when it could not be loaded; the tabs and filters stay usable. */
  result: Page<TicketListItem> | null;
  /** null: the tabs show no counts. */
  overview: SupportOverview | null;
  filters: TicketFilters;
  page: number;
  openId: number | null;
  access: Pick<AdminAccess, "permissions">;
  path: string;
}) {
  const first = (page - 1) * TICKETS_PAGE_SIZE + 1;
  const rows = result?.items.map((k) => ({ k, open: k.id === openId, href: ticketsHref(path, filters, { page, ticket: k.id }) })) ?? [];
  return (
    <Card padding="none" className="@container min-w-0 overflow-hidden">
      <h2 id={TICKET_LIST_ID} tabIndex={-1} className="sr-only">
        {t.listLabel}
      </h2>
      <nav aria-label={t.tabsLabel} className="overflow-x-auto p-3">
        <ul className="flex w-max min-w-full justify-between rounded-full bg-surface-muted">
          {ticketTabs(filters, overview, access).map((tab) => (
            <li key={tab.key}>
              <Link
                href={ticketsHref(path, tab.filters)}
                scroll={false}
                aria-current={tab.current ? "true" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-full px-4 text-small font-semibold whitespace-nowrap transition-colors max-2xl:xl:px-2 max-2xl:xl:text-caption",
                  tab.current ? "bg-green text-white shadow-glow-green" : "text-navy hover:bg-green-50 hover:text-green-700",
                )}
              >
                {tab.count === null ? t.tabs[tab.key] : t.tab(t.tabs[tab.key], tab.count)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {/* The key resets the fields when a link changes the filters. */}
      <TicketFilterBar key={ticketsHref(path, filters)} filters={filters} path={path} categories={handledCategories(access)} admins={overview?.admins ?? []} />
      {!result ? (
        <div className="p-3">
          <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />
        </div>
      ) : result.items.length === 0 ? (
        <Empty filters={filters} path={path} />
      ) : (
        <>
          <Table rows={rows} />
          <ul aria-labelledby={TICKET_LIST_ID} className="border-t border-border @min-[40rem]:hidden">
            {rows.map((r) => (
              <TicketCard key={r.k.id} {...r} />
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-small text-text">{t.showing(first, first + result.items.length - 1, result.total)}</p>
            <Pagination currentPage={page} totalPages={result.totalPages} hrefForPage={(p) => ticketsHref(path, filters, { page: p })} />
          </div>
        </>
      )}
    </Card>
  );
}

type RowProps = { k: TicketListItem; open: boolean; href: string };

function Table({ rows }: { rows: readonly RowProps[] }) {
  const c = t.columns;
  return (
    <table className="w-full text-caption text-text @max-[40rem]:hidden">
      <caption className="sr-only">{t.listLabel}</caption>
      <thead className="bg-navy-50 text-left text-navy [&_th]:px-1.5 [&_th]:py-3 [&_th]:font-semibold [&_th:first-child]:pl-3 [&_th:last-child]:pr-3">
        <tr>
          <th scope="col">{c.number}</th>
          <th scope="col">{c.customer}</th>
          <th scope="col">{c.subject}</th>
          <th scope="col">{c.category}</th>
          <th scope="col">{c.priority}</th>
          <th scope="col">{c.status}</th>
          <th scope="col">{c.date}</th>
          <th scope="col">
            <span className="sr-only">{c.actions}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ k, open, href }) => {
          const [day, time] = formatDateTime(k.createdAt).split(", ");
          return (
          <tr
            key={k.id}
            className={cn(
              "border-t border-border [&>td]:px-1.5 [&>td]:py-2.5 [&>td:first-child]:pl-3 [&>td:last-child]:pr-3",
              open ? "bg-green-50" : "hover:bg-surface-muted",
            )}
          >
            <td className="font-semibold whitespace-nowrap text-navy">{ticketCode(k.id)}</td>
            <td>
              <span className="flex items-center gap-2">
                <CustomerAvatar name={k.customerName} image={k.customerImage} className="@max-[48rem]:hidden" />
                <span className="line-clamp-2 break-words text-navy">{k.customerName || SUPPORT_TEXT.removedAccount}</span>
              </span>
            </td>
            <td className="w-[26%]">
              <Subject k={k} />
            </td>
            <td>
              <CategoryLabel category={k.category} short iconClass="@max-[48rem]:hidden" />
            </td>
            <td>
              <TicketPriorityBadge priority={k.priority} plain />
            </td>
            <td>
              <TicketStatusBadge status={k.status} view="admin" plain />
            </td>
            <td className="whitespace-nowrap">
              <time dateTime={k.createdAt}>
                <span className="block text-navy">{day}</span> {time}
              </time>
            </td>
            <td>
              <View k={k} open={open} href={href} />
            </td>
          </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Subject({ k }: { k: TicketListItem }) {
  return (
    <span className={cn("line-clamp-2 break-words", k.unread && "font-bold text-navy")}>
      {k.unread && (
        <>
          <span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full bg-green" />
          <span className="sr-only">{t.unread}: </span>
        </>
      )}
      {k.subject}
    </span>
  );
}

function View({ k, open, href }: RowProps) {
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={false}
      data-ticket={k.id}
      aria-label={t.viewOf(ticketCode(k.id))}
      aria-current={open ? "true" : undefined}
      className={buttonClasses({ variant: "ghost", size: "sm", className: "border border-border bg-surface px-2.5! text-caption!" })}
    >
      {t.view}
    </Link>
  );
}

function TicketCard({ k, open, href }: RowProps) {
  return (
    <li className={cn("flex flex-col gap-3 border-b border-border p-4", open && "bg-green-50")}>
      <div className="flex items-center justify-between gap-3">
        <span className="font-bold text-navy">{ticketCode(k.id)}</span>
        <TicketStatusBadge status={k.status} view="admin" />
      </div>
      <p className="text-small text-text">
        <Subject k={k} />
      </p>
      <div className="flex items-center gap-2 text-small text-navy">
        <CustomerAvatar name={k.customerName} image={k.customerImage} />
        <span className="min-w-0 flex-1 truncate">{k.customerName || SUPPORT_TEXT.removedAccount}</span>
        <time dateTime={k.createdAt} className="shrink-0 text-caption text-text">
          {formatAccountDate(k.createdAt)}
        </time>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-small">
        <CategoryLabel category={k.category} short />
        <TicketPriorityBadge priority={k.priority} long />
        <span className="ml-auto">
          <View k={k} open={open} href={href} />
        </span>
      </div>
    </li>
  );
}

function Empty({ filters, path }: { filters: TicketFilters; path: string }) {
  const narrowed = isNarrowed(filters);
  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-4 py-14 text-center">
      <IconCircle tone="navy" size="lg">
        <TicketX />
      </IconCircle>
      <p className="text-h4 text-navy">{narrowed ? t.noMatchTitle : t.emptyTitle}</p>
      <p className="max-w-sm text-small text-text">{narrowed ? t.noMatchText : t.emptyText}</p>
      {narrowed && (
        <Link href={ticketsHref(path, { ...NO_TICKET_FILTERS, sort: filters.sort })} scroll={false} className="inline-flex min-h-11 items-center font-semibold text-green underline underline-offset-4">
          {t.clear}
        </Link>
      )}
    </div>
  );
}

export function TicketListSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className="animate-pulse overflow-hidden rounded-card border border-border bg-surface motion-reduce:animate-none">
      <div className="m-3 h-11 rounded-full bg-surface-muted" />
      <div className="m-3 h-12 rounded-full bg-surface-muted" />
      <div className="m-3 h-12 rounded-control bg-surface-muted" />
      {Array.from({ length: TICKETS_PAGE_SIZE }, (_, i) => (
        <div key={i} className="flex h-15 items-center gap-4 border-t border-border px-4">
          <span className="size-8 rounded-full bg-surface-muted" />
          <span className="h-4 flex-1 rounded-full bg-surface-muted" />
        </div>
      ))}
    </div>
  );
}
