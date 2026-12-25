import Link from "next/link";
import { ExternalLink, History, KeyRound, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { ActivityIcon } from "@/components/admin/activity-icon";
import { PanelEmpty } from "@/components/admin/dashboard/panel";
import { ButtonLink } from "@/components/ui/button";
import type { AdminAccess } from "@/lib/admin-access";
import { activityActor, describeActivity, type ActivityEvent } from "@/lib/admin-activity";
import { relativeTime } from "@/lib/admin-dashboard";
import type { AdminPerson, SignInState } from "@/lib/admin-settings";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { TwoFactorBadge } from "./admins-tab";
import { SettingsError, SettingsSection } from "./settings-frame";
import { SignOutButton, TwoFactorSwitch } from "./two-factor-switch";

const s = ADMIN_TEXT.settings;
const t = s.security;

export function SecurityTab({
  required,
  usedSecondFactor,
  people,
  signIns,
  changes,
  access,
  now,
}: {
  required: boolean;
  /** This session used two-factor, so the rule cannot lock this person out. */
  usedSecondFactor: boolean;
  /** null when they could not be read. */
  people: readonly AdminPerson[] | null;
  signIns: Record<string, SignInState>;
  changes: readonly ActivityEvent[] | null;
  access: Pick<AdminAccess, "permissions">;
  now: Date;
}) {
  const without = (people ?? []).filter((p) => p.isActive && signIns[p.id]?.twoFactor === false).length;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <SettingsSection id="two-factor-title" title={t.title} text={t.text} icon={<ShieldCheck />}>
          <TwoFactorSwitch required={required} canTurnOn={usedSecondFactor} without={without} />
          {!required && !usedSecondFactor && (
            <div className="flex flex-col items-start gap-3 rounded-control bg-surface-muted p-4 text-small text-text">
              <p>{t.notYet}</p>
              <p>{t.planNote}</p>
              <ButtonLink href={ROUTES.accountSecurity} variant="outline" size="sm">
                {t.setUp}
              </ButtonLink>
            </div>
          )}
        </SettingsSection>

        <SettingsSection id="sessions-title" title={t.sessionsTitle} text={t.sessionsText} icon={<MonitorSmartphone />}>
          {people === null ? (
            <SettingsError />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {people.map((p) => (
                <Sessions key={p.id} person={p} state={signIns[p.id]} now={now} />
              ))}
            </ul>
          )}
        </SettingsSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <SettingsSection id="clerk-title" title={t.clerkTitle} text={t.clerkText} icon={<KeyRound />}>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-small text-navy">
            {t.clerkItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <a
            href={s.clerkUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 self-start text-small font-semibold text-green underline-offset-4 hover:underline"
          >
            {t.openClerk}
            <ExternalLink aria-hidden="true" className="size-4" />
            <span className="sr-only">{s.newTab}</span>
          </a>
        </SettingsSection>

        <SettingsSection id="changes-title" title={t.changesTitle} icon={<History />}>
          {changes === null ? (
            <SettingsError />
          ) : changes.length === 0 ? (
            <PanelEmpty>{t.noChanges}</PanelEmpty>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {changes.map((e) => {
                const { title, subject } = describeActivity(e, access);
                return (
                  <li key={e.id} className="flex items-start gap-3 py-3 text-small first:pt-0 last:pb-0">
                    <ActivityIcon event={e} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-navy">{title}</p>
                      <p className="break-words text-text">{subject}</p>
                      <p className="break-words text-muted">{activityActor(e).name}</p>
                    </div>
                    <time dateTime={e.occurredAt} className="shrink-0 text-caption text-muted">
                      {relativeTime(e.occurredAt, now)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
          <Link href={ROUTES.adminAuditLog} className="inline-flex min-h-11 items-center self-start text-small font-semibold text-green underline-offset-4 hover:underline">
            {t.viewAll}
          </Link>
        </SettingsSection>
      </div>
    </div>
  );
}

function Sessions({ person: p, state, now }: { person: AdminPerson; state: SignInState | undefined; now: Date }) {
  const name = p.name || p.email || s.admins.unnamed;
  const sessions = state?.sessions ?? null;
  return (
    <li className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
      <WorkerAvatar name={name} photo={null} size="ml" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 text-small">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="font-semibold break-words text-navy">
            {name}
            {p.isMe && <span className="font-normal text-text"> ({s.admins.you})</span>}
          </p>
          <TwoFactorBadge on={state?.twoFactor} label />
        </div>
        <p className="text-text">{sessions === null ? t.sessionsUnknown : t.sessions(sessions.length)}</p>
        {sessions && sessions.length > 0 && (
          <ul className="flex flex-col gap-1 text-text">
            {sessions.map((x) => (
              <li key={x.id} className="break-words">
                {[x.device || t.unknownDevice, x.place, t.lastActive(relativeTime(new Date(x.lastActiveAt).toISOString(), now))]
                  .filter(Boolean)
                  .join(" · ")}
              </li>
            ))}
          </ul>
        )}
        <div>
          {p.isMe ? (
            <ButtonLink href={ROUTES.accountSecurity} variant="outline" size="sm">
              {t.ownSessions}
            </ButtonLink>
          ) : (
            sessions?.length !== 0 && <SignOutButton id={p.id} name={name} />
          )}
        </div>
      </div>
    </li>
  );
}
