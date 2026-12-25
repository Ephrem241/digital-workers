import Link from "next/link";
import { ActivityIcon } from "@/components/admin/activity-icon";
import { Field, Section } from "@/components/admin/detail-section";
import { AuditResultBadge } from "@/components/admin/status-badges";
import { Timeline } from "@/components/ui/timeline";
import { can, type AdminAccess } from "@/lib/admin-access";
import { activityActor, describeActivity, type ActivityEvent } from "@/lib/admin-activity";
import { eventCode, fieldLabel, resultReason, type AuditChange, type AuditDetail } from "@/lib/admin-audit";
import { formatDateTime } from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { IpAddress } from "./audit-view";

const t = ADMIN_TEXT.auditLog;
const activity = ADMIN_TEXT.activity;
type Access = Pick<AdminAccess, "permissions">;

/** Everything recorded about one event, and what happened around it (spec 0017). */
export function AuditEventDetail({ detail, access }: { detail: AuditDetail; access: Access }) {
  const { event: e, related } = detail;
  const { title, subject, href } = describeActivity(e, access);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="flex items-start gap-3 text-h2 break-words">
          <span className="mt-2">
            <ActivityIcon event={e} />
          </span>
          {title}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-navy tabular-nums">{eventCode(e.id)}</span>
          <AuditResultBadge result={e.result} />
        </div>
        <p className="max-w-3xl text-text">{resultReason(e)}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Section id="event-title" title={t.event}>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label={t.columns.id}>{eventCode(e.id)}</Field>
              <Field label={t.columns.when}>
                <time dateTime={e.occurredAt}>{formatDateTime(e.occurredAt)}</time>
              </Field>
              <Field label={t.columns.what}>{e.action ? `${title}: ${activity.actions[e.action]}` : title}</Field>
              <Field label={t.columns.area}>{t.areas[e.area]}</Field>
              <Field label={t.columns.record}>
                {href ? (
                  <Link href={href} className="font-semibold break-words text-navy underline underline-offset-4 hover:text-green-700">
                    {subject}
                  </Link>
                ) : (
                  subject
                )}
              </Field>
            </dl>
          </Section>
          <Changes changes={e.changes} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Person event={e} showIp={can(access, "roles")} />
          <Related events={related} access={access} />
        </div>
      </div>
    </div>
  );
}

function Person({ event, showIp }: { event: AuditDetail["event"]; showIp: boolean }) {
  const who = activityActor(event);
  // Customers' and the system's requests are never stored, so there is nothing to show about them.
  const byAdmin = event.actor !== null && event.actor.role !== "customer";
  return (
    <Section id="person-title" title={t.person}>
      {byAdmin ? (
        <dl className="flex flex-col gap-4">
          <Field label={fieldLabel("name")}>
            <span className="font-semibold text-navy">{who.name}</span>
          </Field>
          {who.role && <Field label={t.role}>{who.role}</Field>}
          {showIp && (
            <>
              <Field label={t.columns.ip}>
                <IpAddress event={event} />
              </Field>
              <Field label={t.browser}>
                <span className="text-small">{event.request?.userAgent ?? t.noIp}</span>
              </Field>
            </>
          )}
        </dl>
      ) : (
        <p className="text-small text-text">{event.actor ? t.customerActor : t.noPerson}</p>
      )}
      {byAdmin && showIp && <p className="text-small text-muted">{t.ipNote}</p>}
    </Section>
  );
}

function Changes({ changes }: { changes: readonly AuditChange[] }) {
  return (
    <Section id="changes-title" title={t.changesTitle}>
      {changes.length === 0 ? (
        <p className="text-small text-muted">{t.noChanges}</p>
      ) : (
        <>
          <table className="w-full table-fixed text-small text-text">
            <caption className="sr-only">{t.changesTitle}</caption>
            <thead className="text-left text-navy [&_th]:pr-3 [&_th]:pb-2 [&_th]:font-semibold">
              <tr>
                <th scope="col">{t.field}</th>
                <th scope="col">{t.before}</th>
                <th scope="col">{t.after}</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={c.field} className="border-t border-border align-top [&>*]:py-2.5 [&>*]:pr-3 [&>*]:break-words">
                  <th scope="row" className="text-left font-medium text-navy">
                    {fieldLabel(c.field)}
                  </th>
                  {c.kept ? (
                    <>
                      <td>{c.from ?? t.notSet}</td>
                      <td className="font-semibold text-navy">{c.to ?? t.notSet}</td>
                    </>
                  ) : (
                    <td colSpan={2}>{t.notKept}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {changes.some((c) => !c.kept) && <p className="text-small text-muted">{t.notKeptNote}</p>}
        </>
      )}
    </Section>
  );
}

function Related({ events, access }: { events: readonly ActivityEvent[]; access: Access }) {
  return (
    <Section id="related-title" title={t.relatedTitle}>
      {events.length === 0 ? (
        <p className="text-small text-muted">{t.noRelated}</p>
      ) : (
        <Timeline
          items={events.map((e) => {
            const { title, subject } = describeActivity(e, access);
            return {
              key: String(e.id),
              title,
              text: `${subject} · ${activityActor(e).name}`,
              at: e.occurredAt,
              time: formatDateTime(e.occurredAt),
              href: ROUTES.adminAuditEvent(e.id),
              bad: e.result !== "success",
            };
          })}
        />
      )}
    </Section>
  );
}
