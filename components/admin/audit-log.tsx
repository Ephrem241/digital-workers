import Link from "next/link";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Page } from "@/lib/account";
import type { AdminAccess } from "@/lib/admin-access";
import {
  activityActor,
  AUDIT_MAX_TOTAL,
  auditHref,
  describeActivity,
  visibleAreas,
  type ActivityEvent,
  type AuditFilters,
} from "@/lib/admin-activity";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { ActivityIcon } from "./activity-icon";

const t = ADMIN_TEXT.auditLog;
type Access = Pick<AdminAccess, "permissions">;

/** "17 Dec 2026, 14:05", Ethiopian time. */
function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
}

/** Filters, entries and pager of /admin/audit-log (spec 0010). Read only. */
export function AuditLog({
  result,
  filters,
  access,
}: {
  result: Page<ActivityEvent>;
  filters: AuditFilters;
  access: Access;
}) {
  const filtered = Boolean(filters.area || filters.from || filters.to);
  const capped = result.total >= AUDIT_MAX_TOTAL;
  return (
    <div className="flex flex-col gap-6">
      <Filters filters={filters} filtered={filtered} access={access} />
      {result.items.length === 0 ? (
        <Card className="flex flex-col items-start gap-4">
          <IconCircle tone="navy">
            <ScrollText />
          </IconCircle>
          <div className="flex flex-col gap-1">
            <p className="text-h4 text-navy">{filtered ? t.noMatchTitle : t.emptyTitle}</p>
            <p className="text-muted">{filtered ? t.noMatchText : t.emptyText}</p>
          </div>
        </Card>
      ) : (
        <>
          <p className="text-small text-muted" aria-live="polite">
            {t.count(result.total, capped)} · {t.page(result.page, result.totalPages)}
            {capped && ` · ${t.capped}`}
          </p>
          <Entries events={result.items} access={access} />
        </>
      )}
      <Pager result={result} filters={filters} />
    </div>
  );
}

/** A plain GET form: works without JavaScript, and the URL keeps the state. */
function Filters({ filters, filtered, access }: { filters: AuditFilters; filtered: boolean; access: Access }) {
  return (
    <form
      method="get"
      action={ROUTES.adminAuditLog}
      role="search"
      aria-label={t.filtersLabel}
      className="grid gap-4 rounded-card border border-border bg-surface p-4 shadow-sm sm:grid-cols-2 sm:p-5 xl:grid-cols-[2fr_1fr_1fr_auto] xl:items-end"
    >
      <div className="sm:col-span-2 xl:col-span-1">
        <Select
          id="audit-area"
          name="area"
          label={t.area}
          placeholder={t.allAreas}
          defaultValue={filters.area ?? ""}
          options={visibleAreas(access).map((a) => ({ value: a, label: t.areas[a] }))}
        />
      </div>
      <Input id="audit-from" name="from" type="date" label={t.from} defaultValue={filters.from ?? ""} />
      <Input id="audit-to" name="to" type="date" label={t.to} defaultValue={filters.to ?? ""} />
      <div className="flex gap-3 sm:col-span-2 xl:col-span-1">
        <Button type="submit" variant="navy" className="flex-1 xl:flex-none">
          {t.apply}
        </Button>
        {filtered && (
          <Link
            href={ROUTES.adminAuditLog}
            className="inline-flex h-12 items-center justify-center rounded-control px-4 font-semibold text-navy hover:bg-surface-muted"
          >
            {t.clear}
          </Link>
        )}
      </div>
    </form>
  );
}

type Row = { event: ActivityEvent; title: string; subject: string; href: string | null; who: ReturnType<typeof activityActor>; when: string };

function RecordLink({ row }: { row: Row }) {
  if (!row.href) return <span className="break-words text-text">{row.subject}</span>;
  return (
    <Link href={row.href} className="font-medium break-words text-navy underline underline-offset-4 hover:text-green-700">
      {row.subject}
    </Link>
  );
}

function Actor({ row }: { row: Row }) {
  return (
    <>
      <span className="font-medium break-words text-navy">{row.who.name}</span>
      {row.who.role && <span className="text-muted"> · {row.who.role}</span>}
    </>
  );
}

/** A table from md up, cards below. */
function Entries({ events, access }: { events: readonly ActivityEvent[]; access: Access }) {
  const rows: Row[] = events.map((event) => ({
    event,
    ...describeActivity(event, access),
    who: activityActor(event),
    when: formatWhen(event.occurredAt),
  }));
  const th = "px-4 py-3 text-left font-semibold text-navy";
  return (
    <>
      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((r) => (
          <li key={r.event.id}>
            <Card padding="md" className="flex flex-col gap-1.5 text-small">
              <p className="flex items-center gap-2 text-body font-semibold text-navy">
                <ActivityIcon event={r.event} />
                {r.title}
              </p>
              <p>
                <RecordLink row={r} />
              </p>
              <p>
                <Actor row={r} />
              </p>
              <time dateTime={r.event.occurredAt} className="text-muted">
                {r.when}
              </time>
            </Card>
          </li>
        ))}
      </ul>
      <Card padding="none" className="hidden overflow-hidden md:block">
        <table className="w-full table-fixed text-small">
          <caption className="sr-only">{t.title}</caption>
          <thead className="bg-surface-muted">
            <tr>
              <th scope="col" className={`${th} w-[19%]`}>{t.when}</th>
              <th scope="col" className={`${th} w-[22%]`}>{t.who}</th>
              <th scope="col" className={`${th} w-[27%]`}>{t.what}</th>
              <th scope="col" className={th}>{t.record}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.event.id} className="border-t border-border align-top [&>td]:px-4 [&>td]:py-3">
                <td className="text-text">
                  <time dateTime={r.event.occurredAt}>{r.when}</time>
                </td>
                <td>
                  <Actor row={r} />
                </td>
                <td>
                  <span className="flex items-start gap-2 font-medium text-navy">
                    <ActivityIcon event={r.event} />
                    {r.title}
                  </span>
                </td>
                <td>
                  <RecordLink row={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

/** Newer and Older only: the log can have hundreds of pages. */
function Pager({ result, filters }: { result: Page<ActivityEvent>; filters: AuditFilters }) {
  const { page, totalPages, items } = result;
  const older = items.length > 0 && page < totalPages;
  if (page <= 1 && !older) return null;
  const href = (p: number) => auditHref(ROUTES.adminAuditLog, filters, p);
  return (
    <nav aria-label={t.pager} className="flex gap-3">
      {page > 1 && (
        <ButtonLink href={href(page - 1)} variant="outline" size="md" leadingIcon={<ChevronLeft aria-hidden="true" />}>
          {t.newer}
        </ButtonLink>
      )}
      {older && (
        <ButtonLink
          href={href(page + 1)}
          variant="outline"
          size="md"
          className="ml-auto"
          trailingIcon={<ChevronRight aria-hidden="true" />}
        >
          {t.older}
        </ButtonLink>
      )}
    </nav>
  );
}
