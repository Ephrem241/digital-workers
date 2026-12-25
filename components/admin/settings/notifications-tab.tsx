"use client";

import { useOptimistic } from "react";
import { Bell } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Switch } from "@/components/ui/switch";
import type { AlertGroup, AlertSettings } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { saveAlertSettings } from "@/lib/services/admin-settings-actions";
import { SettingsSection } from "./settings-frame";
import { useSettingAction } from "./use-setting-action";

const t = ADMIN_TEXT.settings.notifications;

/** Each switch saves at once. Only the kinds this role can receive are listed. */
export function NotificationsTab({ settings, groups }: { settings: AlertSettings; groups: readonly AlertGroup[] }) {
  const [shown, setShown] = useOptimistic(settings);
  const { run, pending, error } = useSettingAction();

  function change(group: AlertGroup, on: boolean) {
    if (pending) return;
    const next = { ...shown, [group]: on };
    run(() => {
      setShown(next);
      return saveAlertSettings(next);
    });
  }

  return (
    <SettingsSection id="notifications-title" title={t.title} text={t.text} icon={<Bell />}>
      {error && <FormAlert tone="error" title={error} />}
      <table className="w-full text-small">
        <caption className="sr-only">{t.title}</caption>
        <thead className="bg-surface-muted text-navy">
          <tr>
            <td className="rounded-l-control" />
            <th scope="col" className="w-24 p-3 font-semibold sm:w-32">{t.inApp}</th>
            <th scope="col" className="w-20 rounded-r-control p-3 font-semibold sm:w-32">{t.email}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            const { label, text } = t.groups[g];
            return (
              <tr key={g} className="border-b border-border last:border-0">
                <th scope="row" className="py-3 pr-2 text-left font-normal">
                  <span className="block font-semibold text-navy">{label}</span>
                  <span className="text-text">{text}</span>
                </th>
                <td className="text-center">
                  <Switch id={`alert-${g}`} label={t.inAppLabel(label)} hideLabel checked={shown[g]} onCheckedChange={(on) => change(g, on)} />
                </td>
                <td className="text-center">
                  <Switch id={`email-${g}`} label={t.emailLabel(label)} hideLabel checked={false} disabled />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-small text-text">{t.emailNote}</p>
    </SettingsSection>
  );
}
