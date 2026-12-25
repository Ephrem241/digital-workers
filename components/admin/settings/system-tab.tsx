import type { ReactNode } from "react";
import { Database, HardDrive, ListChecks, ServerCog, TriangleAlert, Wrench } from "lucide-react";
import { PanelEmpty } from "@/components/admin/dashboard/panel";
import { FormAlert } from "@/components/forms/form-alert";
import { formatDateTime } from "@/lib/admin-dashboard";
import { formatBytes, JOBS_LATE_MS, type Health, type ServerCheck, type SystemHealth, type SystemStatus } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import type { FailedJob } from "@/lib/services/admin";
import { BackupsLink } from "./general-tab";
import { RefreshPagesButton } from "./refresh-pages-button";
import { HealthBadge, SettingRow, SettingsSection } from "./settings-frame";
import { CheckAgainButton, RetryJobButton } from "./system-controls";

const s = ADMIN_TEXT.settings;
const t = s.system;
const jobText = ADMIN_TEXT.dashboard.failedJobs;

export function SystemTab({
  system,
  server,
  health,
  failedJobs,
  backupsUrl,
  now,
}: {
  /** null when the check failed. Its card then says so, never "Working". */
  system: SystemStatus | null;
  server: ServerCheck | null;
  health: SystemHealth;
  failedJobs: readonly FailedJob[];
  backupsUrl: string | null;
  now: Date;
}) {
  const n = (v: number) => v.toLocaleString("en-US");
  const storage = server?.storage;
  const late =
    system?.jobs.oldestDueAt != null && Date.parse(system.checkedAt) - Date.parse(system.jobs.oldestDueAt) > JOBS_LATE_MS;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-h3">{t.title}</h2>
          <p className="text-small text-text">{t.checked(formatDateTime(now.toISOString()))}</p>
        </div>
        <CheckAgainButton />
      </div>

      <div className="grid items-start gap-5 md:grid-cols-2">
        <CheckCard id="database-title" title={t.database} icon={<Database />} state={health.database}>
          {system && (
            <>
              <SettingRow label={t.databaseSize}>{formatBytes(system.database.sizeBytes)}</SettingRow>
              <SettingRow label={t.databaseVersion}>{system.database.version}</SettingRow>
            </>
          )}
        </CheckCard>
        <CheckCard id="storage-title" title={t.storage} icon={<HardDrive />} state={health.storage}>
          {storage && (
            <>
              <SettingRow label={t.publicBucket}>{storage.publicBucket ? t.reachable : t.unreachable}</SettingRow>
              <SettingRow label={t.privateBucket}>{storage.privateBucket ? t.reachable : t.unreachable}</SettingRow>
              <SettingRow label={t.mediaUrl}>{storage.mediaUrl ? t.set : t.missing}</SettingRow>
              <SettingRow label={t.purge}>{storage.purge ? t.set : t.purgeOff}</SettingRow>
            </>
          )}
        </CheckCard>
        <CheckCard id="jobs-title" title={t.jobs} icon={<ListChecks />} state={health.jobs} note={late ? t.late : undefined}>
          {system && (
            <>
              <SettingRow label={t.waiting}>{n(system.jobs.pending)}</SettingRow>
              <SettingRow label={t.running}>{n(system.jobs.running)}</SettingRow>
              <SettingRow label={t.failed}>{n(system.jobs.failed)}</SettingRow>
              {system.schedules?.map((x) => (
                <SettingRow key={x.name} label={x.name}>
                  {!x.active
                    ? t.scheduleOff
                    : x.lastRunAt
                      ? t.schedule(t.runs[x.lastStatus ?? ""] ?? x.lastStatus ?? "", formatDateTime(x.lastRunAt))
                      : t.neverRan}
                </SettingRow>
              ))}
            </>
          )}
        </CheckCard>
        <CheckCard
          id="functions-title"
          title={t.functions}
          icon={<ServerCog />}
          state={health.functions}
          note={server ? t.functionsOk : t.functionsUnknown}
        />
      </div>

      <SettingsSection id="failed-title" title={t.failedTitle} icon={<TriangleAlert className="text-warning" />}>
        {system && system.jobs.failed > failedJobs.length && failedJobs.length === 0 ? (
          <FormAlert tone="error" title={ADMIN_TEXT.errors.loadTitle} />
        ) : failedJobs.length === 0 ? (
          <PanelEmpty>{system ? t.noFailed : t.states.unknown}</PanelEmpty>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {failedJobs.map((job) => {
              const name = jobText.kind[job.kind] ?? job.kind;
              return (
                <li key={job.id} className="flex flex-wrap items-start justify-between gap-3 py-4 text-small first:pt-0 last:pb-0">
                  <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
                    <p className="font-semibold text-navy">{name}</p>
                    <p className="break-words text-text">{job.lastError ?? jobText.noError}</p>
                    <p className="text-muted">
                      {jobText.attempts(job.attempts)}
                      {job.updatedAt && ` · ${jobText.lastTry(formatDateTime(job.updatedAt))}`}
                    </p>
                  </div>
                  <RetryJobButton id={job.id} name={name} />
                </li>
              );
            })}
          </ul>
        )}
      </SettingsSection>

      <SettingsSection id="tools-title" title={t.backupsTitle} text={t.backupsText} icon={<Wrench />}>
        <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
          {backupsUrl && <BackupsLink href={backupsUrl} />}
          <RefreshPagesButton />
        </div>
      </SettingsSection>
    </>
  );
}

function CheckCard({
  id,
  title,
  icon,
  state,
  note,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  state: Health;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <SettingsSection id={id} title={title} icon={icon} action={<HealthBadge state={state} />}>
      {note && <p className="text-small text-text">{note}</p>}
      {children && <dl className="flex flex-col divide-y divide-border">{children}</dl>}
    </SettingsSection>
  );
}
