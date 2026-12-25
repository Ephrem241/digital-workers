import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Eye, ScrollText, Search } from "lucide-react";
import { ActivityIcon } from "@/components/admin/activity-icon";
import { AuditResultBadge } from "@/components/admin/status-badges";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Page } from "@/lib/account";
import { can, type AdminAccess } from "@/lib/admin-access";
import { activityActor, describeActivity, visibleAreas } from "@/lib/admin-activity";
import {
  AUDIT_MAX_TOTAL,
  AUDIT_RESULTS,
  AUDIT_TYPES,
  auditHref,
  auditParams,
  eventCode,
  isFiltered,
  type AuditEvent,
  type AuditFilters,
} from "@/lib/admin-audit";
import { dayAndTime } from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { AuditExportButton } from "./export-button";

const t = ADMIN_TEXT.auditLog;
type Access = Pick<AdminAccess, "permissions">;

export function AuditHeading() {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <h1 className="text-h2">{t.title}</h1>
      <p className="text-text">{t.text}</p>
    </div>
  );
}

/** Filters, entries and pager of /admin/audit-log (spec 0017). Read only. */
export function AuditTable({
  result,
  filters,
  access,
  path,
}: {
  /** null when it could not be loaded; the filters stay usable. */
  result: Page<AuditEvent> | null;
  filters: AuditFilters;
  access: Access;
  path: string;
}) {
  const filtered = isFiltered(filters);
  const superAdmin = can(access, "roles");
  const capped = (result?.total ?? 0) >= AUDIT_MAX_TOTAL;
  return (
    <div className="flex flex-col gap-5">
      {/* The key resets the fields when a link changes the filters. */}
      <Filters key={auditHref(path, filters)} filters={filters} filtered={filtered} access={access} path={path} />
      {result && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-small text-muted" role="status">
            {t.count(result.total, capped)}
            {result.total > 0 && ` · ${t.page(result.page, result.totalPages)}`}
            {capped && ` · ${t.capped}`}
          </p>
          {superAdmin && <AuditExportButton params={auditParams(filters)} disabled={result.total === 0} />}
        </div>
      )}
      {result &&
        (result.items.length === 0 ? (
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
          <Entries events={result.items} access={access} showIp={superAdmin} />
        ))}
      {result && <Pager result={result} filters={filters} path={path} />}
      {superAdmin && (
        <p className="text-small text-text">
          {t.ipNote} {t.signInNote}{" "}
          <a
            href={ADMIN_TEXT.settings.clerkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-navy underline underline-offset-4 hover:text-green-700"
          >
            {t.signInLink}
            <span className="sr-only"> {ADMIN_TEXT.settings.newTab}</span>
          </a>
          .
        </p>
      )}
    </div>
  );
}

/** A plain GET form: works without JavaScript, and the URL keeps the state. */
function Filters({ filters: f, filtered, access, path }: { filters: AuditFilters; filtered: boolean; access: Access; path: string }) {
  const field = "text-small";
  return (
    <form
      method="get"
      action={path}
      role="search"
      aria-label={t.filtersLabel}
      className="grid gap-4 rounded-card border border-border bg-surface p-4 shadow-sm sm:grid-cols-2 sm:p-5 lg:grid-cols-4 lg:items-end"
    >
      <Input
        id="audit-admin" name="admin" type="search" label={t.admin} placeholder={t.adminPlaceholder}
        defaultValue={f.admin} maxLength={80} autoComplete="off" icon={<Search />} className={`h-13 ${field}`}
      />
      <Input
        id="audit-action" name="action" type="search" label={t.action} placeholder={t.actionPlaceholder}
        defaultValue={f.action} maxLength={80} autoComplete="off" icon={<Search />} className={`h-13 ${field}`}
      />
      <Select
        id="audit-area" name="area" label={t.area} placeholder={t.allAreas} defaultValue={f.area ?? ""}
        options={visibleAreas(access).map((a) => ({ value: a, label: t.areas[a] }))} className={field}
      />
      <Select
        id="audit-type" name="type" label={t.type} placeholder={t.allTypes} defaultValue={f.type ?? ""}
        options={AUDIT_TYPES.map((a) => ({ value: a, label: t.types[a] }))} className={field}
      />
      <Select
        id="audit-result" name="result" label={t.result} placeholder={t.allResults} defaultValue={f.result ?? ""}
        options={AUDIT_RESULTS.map((a) => ({ value: a, label: t.results[a] }))} className={field}
      />
      <Input id="audit-from" name="from" type="date" label={t.from} defaultValue={f.from} className={`h-13 ${field}`} />
      <Input id="audit-to" name="to" type="date" label={t.to} defaultValue={f.to} className={`h-13 ${field}`} />
      <div className="flex gap-3">
        <Button type="submit" variant="navy" className="flex-1">
          {t.apply}
        </Button>
        {filtered && (
          <Link
            href={path}
            className="inline-flex h-12 items-center justify-center rounded-control px-4 font-semibold text-navy hover:bg-surface-muted"
          >
            {t.clear}
          </Link>
        )}
      </div>
    </form>
  );
}

const linkClass = "font-medium break-words text-navy underline underline-offset-4 hover:text-green-700";

/** The address, and whether our own server vouched for it. */
export function IpAddress({ event }: { event: Pick<AuditEvent, "actor" | "request"> }) {
  const { actor, request } = event;
  // Only admins' addresses are ever stored.
  if (!request?.ip) return <span className="text-muted">{actor && actor.role !== "customer" ? t.noIp : t.neverIp}</span>;
  return (
    <>
      <span className="break-all tabular-nums">{request.ip}</span>
      {!request.verified && <span className="block text-caption text-muted">{t.notVerified}</span>}
    </>
  );
}

/** One page of entries: a table where its columns fit, cards where they do not. */
function Entries({ events, access, showIp }: { events: readonly AuditEvent[]; access: Access; showIp: boolean }) {
  const rows = events.map((event) => {
    const { title, subject, href } = describeActivity(event, access);
    const code = eventCode(event.id);
    const page = ROUTES.adminAuditEvent(event.id);
    return {
      event,
      title,
      code,
      who: activityActor(event),
      ...dayAndTime(event.occurredAt),
      id: (
        <Link href={page} className="text-caption font-semibold whitespace-nowrap text-navy underline-offset-4 hover:underline">
          {code}
        </Link>
      ),
      record: href ? (
        <Link href={href} className={linkClass}>
          {subject}
        </Link>
      ) : (
        <span className="break-words">{subject}</span>
      ),
      view: (
        <Link
          href={page}
          aria-label={t.view(code)}
          className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-surface text-navy shadow-sm transition-colors hover:border-green hover:text-green pointer-coarse:size-11 [&_svg]:size-icon-md"
        >
          <Eye aria-hidden="true" />
        </Link>
      ),
    };
  });
  const c = t.columns;
  return (
    <div className="@container">
      <Card padding="none" className="overflow-hidden @max-[56rem]:hidden">
        <table className="w-full text-small text-text">
          <caption className="sr-only">{t.title}</caption>
          <thead className="bg-navy-50 text-left text-navy [&_th]:px-2 [&_th]:py-3 [&_th]:font-semibold [&_th:first-child]:pl-4 [&_th:last-child]:pr-4">
            <tr>
              <th scope="col">{c.id}</th>
              <th scope="col">{c.when}</th>
              <th scope="col">{c.who}</th>
              <th scope="col">{c.what}</th>
              <th scope="col">{c.area}</th>
              <th scope="col">{c.record}</th>
              {showIp && <th scope="col">{c.ip}</th>}
              <th scope="col">{c.result}</th>
              <th scope="col">{c.details}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.event.id}
                className="border-t border-border [&>td]:px-2 [&>td]:py-2.5 [&>td:first-child]:pl-4 [&>td:last-child]:pr-4"
              >
                <td>{r.id}</td>
                <td className="whitespace-nowrap">
                  <time dateTime={r.event.occurredAt}>
                    <span className="block text-navy">{r.day}</span>
                    <span className="text-caption">{r.time}</span>
                  </time>
                </td>
                <td className="break-words">
                  <span className="block font-medium text-navy">{r.who.name}</span>
                  {r.who.role && <span className="text-caption">{r.who.role}</span>}
                </td>
                <td>
                  <span className="flex items-start gap-2 font-medium text-navy">
                    <ActivityIcon event={r.event} />
                    {r.title}
                  </span>
                </td>
                <td>{t.areas[r.event.area]}</td>
                <td className="max-w-56">{r.record}</td>
                {showIp && (
                  <td>
                    <IpAddress event={r.event} />
                  </td>
                )}
                <td>
                  <AuditResultBadge result={r.event.result} />
                </td>
                <td>{r.view}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <ul className="flex flex-col gap-3 @min-[56rem]:hidden">
        {rows.map((r) => (
          <li key={r.event.id}>
            <Card padding="md" className="flex flex-col gap-3 text-small text-text">
              <div className="flex items-start justify-between gap-3">
                <p className="flex min-w-0 items-start gap-2 text-body font-semibold text-navy">
                  <ActivityIcon event={r.event} />
                  <span className="min-w-0 break-words">{r.title}</span>
                </p>
                <span className="shrink-0">
                  <AuditResultBadge result={r.event.result} />
                </span>
              </div>
              <p>{r.record}</p>
              <dl className="grid grid-cols-2 gap-3">
                <Fact label={c.who}>
                  {r.who.name}
                  {r.who.role && <span className="block text-caption">{r.who.role}</span>}
                </Fact>
                <Fact label={c.when}>
                  <time dateTime={r.event.occurredAt}>
                    {r.day}, {r.time}
                  </time>
                </Fact>
                <Fact label={c.area}>{t.areas[r.event.area]}</Fact>
                {showIp && (
                  <Fact label={c.ip}>
                    <IpAddress event={r.event} />
                  </Fact>
                )}
              </dl>
              <div className="flex items-center justify-between gap-3">
                {r.id}
                {r.view}
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

/** Newer and Older only: the log can have hundreds of pages. */
function Pager({ result, filters, path }: { result: Page<AuditEvent>; filters: AuditFilters; path: string }) {
  const { page, totalPages, items } = result;
  const older = items.length > 0 && page < totalPages;
  if (page <= 1 && !older) return null;
  return (
    <nav aria-label={t.pager} className="flex gap-3">
      {page > 1 && (
        <ButtonLink
          href={auditHref(path, filters, page - 1)}
          variant="outline"
          size="md"
          leadingIcon={<ChevronLeft aria-hidden="true" />}
        >
          {t.newer}
        </ButtonLink>
      )}
      {older && (
        <ButtonLink
          href={auditHref(path, filters, page + 1)}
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

export function AuditTableSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className="flex animate-pulse flex-col gap-5 motion-reduce:animate-none">
      <div className="h-48 rounded-card bg-surface" />
      <Card className="flex flex-col gap-3">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-12 rounded-control bg-surface-muted" />
        ))}
      </Card>
    </div>
  );
}
