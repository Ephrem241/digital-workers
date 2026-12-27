import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Bell, CreditCard, Database, Image as ImageIcon, Info, ScrollText, Settings, ShieldCheck, TriangleAlert, Zap } from "lucide-react";
import { formatDateTime } from "@/lib/admin-dashboard";
import { NOTIFICATION_CATEGORIES, type NotificationPreferences } from "@/lib/admin-notifications";
import type { AdminSettings, ProviderStatus } from "@/lib/admin-settings";
import type { BuildInfo } from "@/lib/build-info";
import { formatAccountDate } from "@/lib/account";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { Badge } from "@/components/ui/badge";
import { BrandImages } from "./brand-images";
import { GeneralForm } from "./general-form";
import { MaintenanceForm } from "./maintenance-form";
import { quickActionLook } from "./quick-action-look";
import { RefreshPagesButton } from "./refresh-pages-button";
import { SettingRow, SettingsSection } from "./settings-frame";

const t = ADMIN_TEXT.settings;

export function GeneralTab({
  settings: s,
  providers,
  notifications,
  build,
  backupsUrl,
}: {
  settings: AdminSettings;
  /** null when they could not be read. */
  providers: readonly ProviderStatus[] | null;
  notifications: NotificationPreferences | null;
  build: BuildInfo;
  backupsUrl: string | null;
}) {
  const couldNot = <p className="text-small text-text">{ADMIN_TEXT.errors.loadTitle}</p>;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,54fr)_minmax(0,24fr)_minmax(0,22fr)]">
      <div className="flex min-w-0 flex-col gap-5 lg:col-span-2 xl:col-span-1">
        <SettingsSection id="general-title" title={t.general.title} text={t.general.text} icon={<Settings />}>
          <GeneralForm settings={s} titleId="general-title" />
          <p className="text-caption text-muted">{t.updated(formatDateTime(s.updatedAt), s.updatedBy)}</p>
        </SettingsSection>
        <SettingsSection
          id="maintenance-title"
          title={t.maintenance.title}
          text={t.maintenance.text}
          icon={<TriangleAlert className="text-warning" />}
        >
          <MaintenanceForm key={s.maintenanceMessage} on={s.maintenanceOn} message={s.maintenanceMessage} />
        </SettingsSection>
        <Summary
          id="providers-title"
          title={t.summaries.providers}
          text={t.summaries.providersText}
          icon={<CreditCard />}
          link={{ tab: "payments", label: t.summaries.providersLink }}
        >
          {providers === null ? (
            couldNot
          ) : providers.length === 0 ? (
            <p className="text-small text-text">{t.payments.emptyTitle}.</p>
          ) : (
            <Rows
              rows={providers.map((p) => ({ label: p.name, on: p.isEnabled }))}
              words={[t.payments.active, t.payments.inactive]}
            />
          )}
        </Summary>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <SettingsSection compact id="logo-title" title={t.logo.title} text={t.logo.text} icon={<ImageIcon />}>
          <BrandImages settings={s} />
        </SettingsSection>
        <Summary
          compact
          id="notifications-title"
          title={t.summaries.notifications}
          text={t.summaries.notificationsText}
          icon={<Bell />}
          link={{ tab: "notifications", label: t.summaries.notificationsLink }}
        >
          {notifications ? (
            <Rows
              rows={NOTIFICATION_CATEGORIES.map((c) => ({
                label: t.notifications.groups[c].label,
                on: c === "security" || notifications[c],
              }))}
            />
          ) : (
            couldNot
          )}
        </Summary>
        <Summary
          compact
          id="security-title"
          title={t.summaries.security}
          text={t.summaries.securityText}
          icon={<ShieldCheck />}
          link={{ tab: "security", label: t.summaries.securityLink }}
        >
          <Rows rows={[{ label: t.summaries.twoFactor, on: s.requireAdmin2fa }]} />
          <p className="text-small text-text">{t.summaries.lockout}</p>
        </Summary>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <SettingsSection compact id="info-title" title={t.info.title} icon={<Info />}>
          <dl className="flex flex-col divide-y divide-border">
            <SettingRow label={t.info.version}>{build.version}</SettingRow>
            <SettingRow label={t.info.buildDate}>{formatAccountDate(build.date)}</SettingRow>
            <SettingRow label={t.info.database}>{t.info.databaseValue}</SettingRow>
            <SettingRow label={t.info.environment}>{t.info.environments[build.environment] ?? build.environment}</SettingRow>
          </dl>
        </SettingsSection>
        <SettingsSection compact id="quick-title" title={t.quick.title} icon={<Zap className="text-accent" />}>
          <div className="flex flex-col gap-3">
            <Link href={ROUTES.adminAuditLog} className={quickActionLook}>
              <ScrollText aria-hidden="true" />
              {t.quick.auditLog}
            </Link>
            {backupsUrl && <BackupsLink href={backupsUrl} />}
            <RefreshPagesButton />
          </div>
        </SettingsSection>
      </div>
    </div>
  );
}

export function BackupsLink({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={quickActionLook}>
      <Database aria-hidden="true" />
      <span>
        {t.quick.backups} <span className="sr-only">({t.quick.backupsHint})</span>
      </span>
    </a>
  );
}

function Rows({
  rows,
  words = [t.summaries.on, t.summaries.off],
}: {
  rows: readonly { label: string; on: boolean }[];
  words?: readonly [string, string] | string[];
}) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {rows.map(({ label, on }) => (
        <li key={label} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-small text-navy">
          <span className="min-w-0 break-words">{label}</span>
          <Badge tone={on ? "success" : "neutral"}>{on ? words[0] : words[1]}</Badge>
        </li>
      ))}
    </ul>
  );
}

function Summary({
  link,
  children,
  ...section
}: {
  compact?: boolean;
  id: string;
  title: string;
  text: string;
  icon: ReactNode;
  link: { tab: string; label: string };
  children: ReactNode;
}) {
  return (
    <SettingsSection {...section}>
      {children}
      <Link
        href={ROUTES.adminSettingsTab(link.tab)}
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-small font-semibold text-green underline-offset-4 hover:underline"
      >
        {link.label}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </SettingsSection>
  );
}
