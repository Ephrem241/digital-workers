"use client";

import { useState } from "react";
import { CircleDollarSign, Clock, Globe } from "lucide-react";
import { Textarea } from "@/components/admin/form-bits";
import { Input } from "@/components/ui/input";
import { GENERAL_LIMITS, type AdminSettings } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { saveGeneralSettings } from "@/lib/services/admin-settings-actions";
import { SettingsForm } from "./settings-form";

const t = ADMIN_TEXT.settings.general;

export function GeneralForm({ settings: s, titleId }: { settings: AdminSettings; titleId: string }) {
  return (
    <SettingsForm version={s.version} titleId={titleId} action={saveGeneralSettings}>
      {(errors) => (
        <>
          <div className="grid items-start gap-5 md:grid-cols-2">
            <Input
              id="settings-name"
              name="name"
              label={t.name}
              requiredMark
              required
              maxLength={GENERAL_LIMITS.nameMax}
              autoComplete="off"
              defaultValue={s.name}
              error={errors.name}
            />
            <Description value={s.description} error={errors.description} />
            <Input
              id="settings-email"
              name="supportEmail"
              type="email"
              label={t.supportEmail}
              hint={t.supportHint}
              maxLength={GENERAL_LIMITS.emailMax}
              autoComplete="off"
              defaultValue={s.supportEmail ?? ""}
              error={errors.supportEmail}
            />
            <Input
              id="settings-phone"
              name="supportPhone"
              type="tel"
              label={t.supportPhone}
              placeholder={t.phonePlaceholder}
              autoComplete="off"
              defaultValue={s.supportPhone ?? ""}
              error={errors.supportPhone}
            />
          </div>
          <div className="flex flex-col gap-3 rounded-control bg-surface-muted p-4">
            <dl className="grid gap-4 sm:grid-cols-3">
              {[
                { icon: <Globe />, label: t.language, value: t.languageValue },
                { icon: <CircleDollarSign />, label: t.currency, value: t.currencyValue },
                { icon: <Clock />, label: t.timezone, value: t.timezoneValue },
              ].map(({ icon, label, value }) => (
                <div key={label} className="flex min-w-0 flex-col gap-1">
                  <dt className="text-small text-text">{label}</dt>
                  <dd className="flex items-center gap-2 text-small font-semibold text-navy [&_svg]:size-4.5 [&_svg]:shrink-0">
                    <span aria-hidden="true" className="contents">{icon}</span>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-small text-text">{t.fixedNote}</p>
          </div>
        </>
      )}
    </SettingsForm>
  );
}

function Description({ value, error }: { value: string; error?: string }) {
  const [length, setLength] = useState(value.length);
  return (
    <Textarea
      id="settings-description"
      name="description"
      label={t.description}
      requiredMark
      required
      maxLength={GENERAL_LIMITS.descriptionMax}
      hint={t.count(length, GENERAL_LIMITS.descriptionMax)}
      defaultValue={value}
      onChange={(event) => setLength(event.target.value.length)}
      error={error}
      className="min-h-24"
    />
  );
}
