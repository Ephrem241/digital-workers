import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Briefcase, CalendarDays, Clock, CreditCard, Headset, MapPin, MousePointerClick, PencilLine, SearchX, UserRound, X } from "lucide-react";
import { ListError } from "@/components/account/list-states";
import { PaymentBadge, TestModeBadge, VerificationBadge } from "@/components/admin/status-badges";
import { AdminPhoto, PrivatePhotos } from "@/components/admin/workers/private-photos";
import { TicketPriorityBadge, TicketStatusBadge } from "@/components/support/badges";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import type { AdminAccess } from "@/lib/admin-access";
import { activityActor } from "@/lib/admin-activity";
import { formatDateTime, relativeTime } from "@/lib/admin-dashboard";
import { describeNotification, detailAction, type NotificationDetail } from "@/lib/admin-notifications";
import { ADMIN_TEXT, SUPPORT_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { ticketCode } from "@/lib/support";
import { cn } from "@/lib/utils";
import type { VerificationStatus } from "@/types";
import { DetailActions } from "./detail-actions";
import { NotificationIcon, PriorityBadge } from "./notification-icon";
import { OpenNotification } from "./open-notification";

const t = ADMIN_TEXT.notifications;
const d = t.detail;

/** The right column. `detail`: undefined when nothing is open, null when it was not found. */
export function NotificationDetails({
  detail,
  access,
  closeHref,
  now,
}: {
  detail: NotificationDetail | null | "error" | undefined;
  access: Pick<AdminAccess, "permissions">;
  closeHref: string;
  now: Date;
}) {
  if (detail === undefined) {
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
  if (detail === "error") {
    return (
      <Frame closeHref={closeHref}>
        <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />
      </Frame>
    );
  }
  if (detail === null) {
    return (
      <Frame closeHref={closeHref}>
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

  const n = detail.notification;
  const words = describeNotification(n, access);
  const at = n.event.occurredAt;
  return (
    // The key starts afresh for each notification.
    <OpenNotification key={n.id} id={n.id} read={n.read}>
      <Frame closeHref={closeHref}>
        <div className="flex items-start gap-4 border-b border-border pb-5 sm:gap-6">
          <NotificationIcon size="lg" kind={n.event.kind} category={n.category} />
          <div className="flex min-w-0 flex-col gap-2">
            <h3 className="text-h4">{words.title}</h3>
            <p className="text-small break-words text-text">{words.text}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge tone="success" icon={<Clock />}>
                <time dateTime={at}>
                  {relativeTime(at, now)} · {formatDateTime(at)}
                </time>
              </Badge>
              <PriorityBadge priority={n.priority} long />
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <h4 className="text-body font-bold text-navy">{d.about}</h4>
          <p className="text-small break-words text-text">{words.detail}</p>
        </div>
        <Record detail={detail} />
        <DetailActions id={n.id} archived={n.archived} read={n.read} action={detailAction(detail, access)} closeHref={closeHref} />
      </Frame>
    </OpenNotification>
  );
}

function Frame({ closeHref, children }: { closeHref: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Link
        href={closeHref}
        scroll={false}
        className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-navy hover:text-green-700 xl:hidden"
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        {d.back}
      </Link>
      <Card padding="none" role="region" aria-labelledby="notification-details" className="min-w-0">
        <div className="flex min-h-14 items-center gap-3 border-b border-border py-1 pr-2 pl-4 sm:pl-5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-green" />
          <h2 id="notification-details" tabIndex={-1} className="flex-1 text-h4 outline-none">
            {d.title}
          </h2>
          <Link
            href={closeHref}
            scroll={false}
            aria-label={d.close}
            className="inline-flex size-11 items-center justify-center rounded-full text-navy hover:bg-surface-muted max-xl:hidden"
          >
            <X aria-hidden="true" className="size-5" />
          </Link>
        </div>
        <div className="flex flex-col gap-5 p-4 sm:p-5">{children}</div>
      </Card>
    </div>
  );
}

/** The record it is about, as it is now. */
function Record({ detail }: { detail: NotificationDetail }) {
  const { notification: n, worker, payment, person, ticket } = detail;
  const e = n.event;

  if (n.category === "support" && ticket) {
    return (
      <Box
        title={ticketCode(ticket.id)}
        badges={
          <>
            <TicketStatusBadge status={ticket.status} view="admin" />
            <TicketPriorityBadge priority={ticket.priority} long />
          </>
        }
      >
        <Fact icon={<Headset />}>{SUPPORT_TEXT.categories[ticket.category]}</Fact>
      </Box>
    );
  }

  if (n.category === "payments" && payment) {
    return (
      <Box title={formatEtb(payment.amountSantim)} badges={<>{payment.test && <TestModeBadge />}<PaymentBadge status={payment.status} /></>}>
        {e.worker && <Fact icon={<UserRound />}>{e.worker.name}</Fact>}
        {n.reference && <Fact icon={<CreditCard />}>{d.reference}: {n.reference}</Fact>}
      </Box>
    );
  }
  if (n.category === "workers" && worker && e.worker) {
    const place = [worker.location, worker.area].filter(Boolean).join(", ");
    return (
      <PrivatePhotos photoIds={worker.photoId && !e.worker.photoKey ? [worker.photoId] : []}>
        <Box
          title={e.worker.name}
          badges={worker.status in ADMIN_TEXT.verification && <VerificationBadge status={worker.status as VerificationStatus} />}
          photo={
            <AdminPhoto
              name={e.worker.name}
              photoKey={e.worker.photoKey}
              photoId={worker.photoId}
              sizes="112px"
              className="size-20 rounded-control text-h4 sm:size-28"
            />
          }
        >
          <Fact icon={<Briefcase />}>{e.worker.profession}</Fact>
          {place && <Fact icon={<MapPin />}>{place}</Fact>}
          <Fact icon={<CalendarDays />}>{d.submitted}: {formatDateTime(worker.createdAt)}</Fact>
        </Box>
      </PrivatePhotos>
    );
  }
  if ((n.category === "customers" || n.category === "security") && person && e.profile) {
    return (
      <Box
        title={e.profile.name || ADMIN_TEXT.activity.unnamed}
        badges={n.category === "security" && <Badge tone="info">{ADMIN_TEXT.roles[person.role] ?? person.role}</Badge>}
      >
        {n.category === "customers" && e.worker && <Fact icon={<Briefcase />}>{d.worker}: {e.worker.name}</Fact>}
        <Fact icon={<CalendarDays />}>{d.joined}: {formatDateTime(person.createdAt)}</Fact>
        {n.category === "security" && e.actor && <Fact icon={<UserRound />}>{d.by}: {activityActor(e).name}</Fact>}
      </Box>
    );
  }
  if (e.kind === "access_denied" || n.category === "system" || e.kind === "payment_provider_changed" || e.kind === "two_factor_optional") {
    if (!e.actor && e.changed.length === 0) return null;
    return (
      <Box>
        {e.actor && <Fact icon={<UserRound />}>{d.by}: {activityActor(e).name}</Fact>}
        {e.changed.length > 0 && <Fact icon={<PencilLine />}>{d.changed}: {e.changed.join(", ")}</Fact>}
      </Box>
    );
  }
  return <p className="rounded-control bg-surface-muted p-4 text-small text-text">{d.gone}</p>;
}

function Box({ title, badges, photo, children }: { title?: string; badges?: ReactNode; photo?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-control border border-navy-100 bg-info-50 p-3 sm:gap-5">
      {photo}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {title && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <p className="text-body font-bold break-words text-navy">{title}</p>
            {badges}
          </div>
        )}
        <ul className="flex flex-col gap-1.5 text-small text-text">{children}</ul>
      </div>
    </div>
  );
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-navy [&_svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

/** Hidden below 1280px unless a notification is open: the list has the place then. */
export function NotificationDetailsSkeleton({ open = false }: { open?: boolean }) {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className={cn("h-120 animate-pulse rounded-card border border-border bg-surface motion-reduce:animate-none", !open && "max-xl:hidden")} />
  );
}
