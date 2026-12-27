import Link from "next/link";
import { BellOff, ChevronRight } from "lucide-react";
import { ListError } from "@/components/account/list-states";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Pagination } from "@/components/ui/pagination";
import type { Page } from "@/lib/account";
import type { AdminAccess } from "@/lib/admin-access";
import { formatDateTime, relativeTime } from "@/lib/admin-dashboard";
import {
  describeNotification,
  isNarrowed,
  notificationsHref,
  NOTIFICATIONS_PAGE_SIZE,
  visibleCategories,
  type AdminNotification,
  type NotificationFilters,
  type NotificationOverview,
} from "@/lib/admin-notifications";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { FilterBar } from "./filter-bar";
import { NotificationIcon, PriorityBadge, UnreadDot } from "./notification-icon";
import { NOTIFICATION_LIST_ID, notificationRowId } from "./row-ids";

const t = ADMIN_TEXT.notifications;
type Access = Pick<AdminAccess, "permissions">;

export function NotificationList({
  result,
  overview,
  filters,
  page,
  openId,
  access,
  path,
  now,
}: {
  /** null when it could not be loaded; the tabs and filters stay usable. */
  result: Page<AdminNotification> | null;
  /** null: the tabs show no counts. */
  overview: NotificationOverview | null;
  filters: NotificationFilters;
  page: number;
  openId: number | null;
  access: Access;
  path: string;
  now: Date;
}) {
  const first = (page - 1) * NOTIFICATIONS_PAGE_SIZE + 1;
  return (
    <Card padding="none" className="min-w-0 overflow-hidden">
      <h2 id={NOTIFICATION_LIST_ID} tabIndex={-1} className="sr-only">
        {t.listLabel}
      </h2>
      <Tabs overview={overview} filters={filters} access={access} path={path} />
      {/* The key resets the fields when a link changes the filters. */}
      <FilterBar key={notificationsHref(path, filters)} filters={filters} path={path} />
      {!result ? (
        <div className="p-3">
          <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />
        </div>
      ) : result.items.length === 0 ? (
        <Empty filters={filters} path={path} />
      ) : (
        <>
          <ul aria-labelledby={NOTIFICATION_LIST_ID} className="border-t border-border">
            {result.items.map((n) => (
              <li key={n.id} className="border-b border-border">
                <Row n={n} open={n.id === openId} href={notificationsHref(path, filters, { page, open: n.id })} access={access} now={now} />
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-small text-text">{t.showing(first, first + result.items.length - 1, result.total)}</p>
            <Pagination currentPage={page} totalPages={result.totalPages} hrefForPage={(p) => notificationsHref(path, filters, { page: p })} />
          </div>
        </>
      )}
    </Card>
  );
}

function Tabs({ overview, filters, access, path }: { overview: NotificationOverview | null; filters: NotificationFilters; access: Access; path: string }) {
  const tabs = [
    { category: null, label: t.all as string, count: overview?.total },
    ...visibleCategories(access).map((c) => ({ category: c, label: t.categories[c] as string, count: overview ? (overview.categories[c] ?? 0) : undefined })),
  ];
  return (
    <nav aria-label={t.tabsLabel} className="overflow-x-auto p-3">
      <ul className="flex w-max min-w-full justify-between rounded-full bg-surface-muted">
        {tabs.map(({ category, label, count }) => {
          const current = filters.category === category;
          return (
            <li key={label}>
              <Link
                href={notificationsHref(path, { ...filters, category })}
                scroll={false}
                aria-current={current ? "true" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-full px-4 text-small font-semibold whitespace-nowrap transition-colors max-2xl:xl:px-2 max-2xl:xl:text-caption",
                  current ? "bg-green text-white shadow-glow-green" : "text-navy hover:bg-green-50 hover:text-green-700",
                )}
              >
                {count === undefined ? label : t.tab(label, count)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Row({ n, open, href, access, now }: { n: AdminNotification; open: boolean; href: string; access: Access; now: Date }) {
  const words = describeNotification(n, access);
  return (
    <Link
      id={notificationRowId(n.id)}
      href={href}
      scroll={false}
      prefetch={false}
      aria-current={open ? "true" : undefined}
      className={cn(
        "flex min-h-19 items-center gap-3 border-l-3 px-3 py-2 transition-colors sm:gap-4 sm:px-4",
        "focus-visible:-outline-offset-2",
        open ? "border-green bg-green-50" : "border-transparent hover:bg-surface-muted",
      )}
    >
      <UnreadDot kind={n.event.kind} category={n.category} read={n.read} />
      <NotificationIcon kind={n.event.kind} category={n.category} className="max-[22rem]:hidden" />
      <span className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 sm:flex-row sm:items-center">
        <span className="min-w-0 flex-1">
          <span className={cn("block text-body text-navy", n.read ? "font-medium" : "font-bold")}>
            {!n.read && <span className="sr-only">{t.unread}: </span>}
            {words.title}
          </span>
          <span className="line-clamp-2 text-small break-words text-text">{words.text}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3 max-sm:flex-row-reverse max-sm:justify-end">
          <time dateTime={n.event.occurredAt} title={formatDateTime(n.event.occurredAt)} className="text-caption whitespace-nowrap text-text">
            {relativeTime(n.event.occurredAt, now)}
          </time>
          <PriorityBadge priority={n.priority} />
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-navy max-sm:hidden" />
    </Link>
  );
}

function Empty({ filters, path }: { filters: NotificationFilters; path: string }) {
  const narrowed = isNarrowed(filters);
  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-4 py-14 text-center">
      <IconCircle tone="navy" size="lg">
        <BellOff />
      </IconCircle>
      <p className="text-h4 text-navy">{narrowed ? t.noMatchTitle : t.emptyTitle}</p>
      <p className="max-w-sm text-small text-text">{narrowed ? t.noMatchText : t.emptyText}</p>
      {narrowed && (
        <Link
          href={notificationsHref(path, { category: filters.category, q: "", period: null, priority: null, state: null, sort: filters.sort })}
          scroll={false}
          className="inline-flex min-h-11 items-center font-semibold text-green underline underline-offset-4"
        >
          {t.clear}
        </Link>
      )}
    </div>
  );
}

export function NotificationListSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className="animate-pulse overflow-hidden rounded-card border border-border bg-surface motion-reduce:animate-none">
      <div className="m-3 h-11 rounded-full bg-surface-muted" />
      <div className="m-3 h-12 rounded-full bg-surface-muted" />
      {Array.from({ length: NOTIFICATIONS_PAGE_SIZE }, (_, i) => (
        <div key={i} className="flex h-19 items-center gap-4 border-t border-border px-4">
          <span className="size-12 rounded-full bg-surface-muted" />
          <span className="h-4 flex-1 rounded-full bg-surface-muted" />
        </div>
      ))}
    </div>
  );
}
