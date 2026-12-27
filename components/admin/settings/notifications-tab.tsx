"use client";

import { useOptimistic } from "react";
import { Bell } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Switch } from "@/components/ui/switch";
import type { NotificationCategory, NotificationPreferences } from "@/lib/admin-notifications";
import { ADMIN_TEXT } from "@/lib/constants";
import { saveNotificationPreferences } from "@/lib/services/admin-notification-actions";
import { SettingsSection } from "./settings-frame";
import { useSettingAction } from "./use-setting-action";

const t = ADMIN_TEXT.settings.notifications;

/** Each switch saves at once. Only the categories this role can receive are listed; nobody can turn Security off. */
export function NotificationsTab({ settings, categories }: { settings: NotificationPreferences; categories: readonly NotificationCategory[] }) {
  const [shown, setShown] = useOptimistic(settings);
  const { run, pending, error } = useSettingAction();

  function change(category: keyof NotificationPreferences, on: boolean) {
    if (pending) return;
    const next = { ...shown, [category]: on };
    run(() => {
      setShown(next);
      return saveNotificationPreferences(next);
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
          {categories.map((g) => {
            const { label, text } = t.groups[g];
            return (
              <tr key={g} className="border-b border-border last:border-0">
                <th scope="row" className="py-3 pr-2 text-left font-normal">
                  <span className="block font-semibold text-navy">{label}</span>
                  <span className="text-text">{text}</span>
                </th>
                <td className="text-center">
                  {g === "security" ? (
                    <Switch id="notify-security" label={t.lockedLabel(label)} hideLabel checked disabled />
                  ) : (
                    <Switch id={`notify-${g}`} label={t.inAppLabel(label)} hideLabel checked={shown[g]} onCheckedChange={(on) => change(g, on)} />
                  )}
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
