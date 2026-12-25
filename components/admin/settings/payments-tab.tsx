"use client";

import { useState } from "react";
import { Check, ChevronDown, CircleCheck, CircleX, CreditCard, FlaskConical, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { IconCircle } from "@/components/ui/icon-circle";
import { formatAccountDate } from "@/lib/account";
import { formatDateTime } from "@/lib/admin-dashboard";
import type { ProviderStatus, ServerCheck } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { setPaymentProvider } from "@/lib/services/admin-settings-actions";
import { cn } from "@/lib/utils";
import { ConfirmButton, ConfirmSwitch } from "./confirm-controls";
import { SettingRow, SettingsSection } from "./settings-frame";

const t = ADMIN_TEXT.settings.payments;

export function PaymentsTab({
  providers,
  check,
  canEdit,
}: {
  providers: readonly ProviderStatus[];
  /** null when the server functions did not answer. */
  check: ServerCheck | null;
  canEdit: boolean;
}) {
  return (
    <SettingsSection id="payments-title" title={t.title} text={t.text} icon={<CreditCard />}>
      {!canEdit && <p className="text-small text-text">{t.readOnly}</p>}
      {providers.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-control bg-surface-muted px-4 py-10 text-center">
          <IconCircle tone="navy">
            <Wallet />
          </IconCircle>
          <p className="text-h4 text-navy">{t.emptyTitle}</p>
          <p className="max-w-lg text-small text-text">{t.emptyText}</p>
        </div>
      ) : (
        <ul aria-label={t.listLabel} className="flex flex-col divide-y divide-border">
          {providers.map((p) => (
            <Provider key={p.code} provider={p} server={check?.providers.find((c) => c.code === p.code) ?? null} canEdit={canEdit} />
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}

function Provider({
  provider: p,
  server,
  canEdit,
}: {
  provider: ProviderStatus;
  server: ServerCheck["providers"][number] | null;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelId = `provider-${p.code}`;
  const other = p.mode === "live" ? "test" : "live";
  return (
    <li className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <span aria-hidden="true" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy">
          <CreditCard className="size-6" />
        </span>
        <div className="min-w-36 flex-1">
          <p className="font-semibold break-words text-navy">{p.name}</p>
          <p className="text-small break-words text-text">{p.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {p.isEnabled ? (
            <Badge tone="success" icon={<CircleCheck />}>{t.active}</Badge>
          ) : (
            <Badge icon={<CircleX />}>{t.inactive}</Badge>
          )}
          {p.mode === "test" && <Badge tone="warning" icon={<FlaskConical />}>{t.test}</Badge>}
        </div>
        {canEdit && (
          <ConfirmSwitch
            id={`switch-${p.code}`}
            label={t.switch(p.name)}
            hideLabel
            checked={p.isEnabled}
            on={{ title: t.onTitle(p.name), text: t.onText, label: t.turnOn }}
            off={{ title: t.offTitle(p.name), text: t.offText, label: t.turnOff, danger: true }}
            action={(next) => setPaymentProvider(p.code, next, p.mode)}
          />
        )}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={t.detailsOf(p.name)}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-11 items-center gap-2 rounded-control border border-border bg-surface px-4 text-small font-semibold text-navy transition-colors hover:border-green"
        >
          {t.details}
          <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        </button>
      </div>
      <div id={panelId} hidden={!open} className="rounded-control bg-surface-muted p-4">
        <dl className="grid gap-x-8 divide-y divide-border">
          <SettingRow label={t.mode}>{p.mode === "live" ? t.live : t.test}</SettingRow>
          <SettingRow label={t.ready}>{p.readyAt ? t.readyYes(formatAccountDate(p.readyAt)) : t.readyNo}</SettingRow>
          <SettingRow label={t.integration}>{!server ? t.unknown : server.integrated ? t.integrated : t.notIntegrated}</SettingRow>
          <SettingRow label={t.secrets}>
            {!server ? (
              t.unknown
            ) : server.secrets.length === 0 ? (
              t.noSecrets
            ) : (
              <ul className="flex flex-col gap-1">
                {server.secrets.map((s) => (
                  <li key={s.name} className="flex flex-wrap items-center gap-2">
                    <code className="break-all">{s.name}</code>
                    <Badge tone={s.set ? "success" : "error"} icon={s.set ? <Check /> : <CircleX />}>
                      {s.set ? t.set : t.missing}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </SettingRow>
          <SettingRow label={t.webhook}>
            {server?.webhookUrl ? <code className="break-all">{server.webhookUrl}</code> : t.unknown}
          </SettingRow>
          <SettingRow label={t.lastEvent}>{p.lastEventAt ? formatDateTime(p.lastEventAt) : t.never}</SettingRow>
          <SettingRow label={t.errors}>{p.errors7d.toLocaleString("en-US")}</SettingRow>
          <SettingRow label={t.open}>{p.openPayments.toLocaleString("en-US")}</SettingRow>
        </dl>
        {canEdit && (
          <div className="mt-3">
            {p.isEnabled ? (
              <p className="text-small text-text">{t.modeOffFirst}</p>
            ) : (
              <ConfirmButton
                ask={{
                  title: t.modeTitle(p.name, (other === "live" ? t.live : t.test).toLowerCase()),
                  text: other === "live" ? t.liveText : t.testText,
                  label: t.switchMode,
                }}
                action={() => setPaymentProvider(p.code, false, other)}
              >
                {other === "live" ? t.toLive : t.toTest}
              </ConfirmButton>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
