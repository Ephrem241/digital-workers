"use client";

import { Input } from "@/components/ui/input";
import { santimToEtbInput } from "@/lib/admin";
import type { PriceRules } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { savePriceRules } from "@/lib/services/admin-settings-actions";
import { SettingsForm } from "./settings-form";

const t = ADMIN_TEXT.settings.pricing;

export function PriceRulesForm({ rules: r, titleId }: { rules: PriceRules; titleId: string }) {
  const field = { inputMode: "decimal", autoComplete: "off" } as const;
  return (
    <SettingsForm
      version={r.version}
      titleId={titleId}
      action={savePriceRules}
      confirm={{ title: t.confirmTitle, text: `${t.confirmText} ${t.note}` }}
    >
      {(errors) => (
        <div className="grid items-start gap-5 sm:grid-cols-3">
          <Input
            {...field}
            id="price-default"
            name="default"
            label={t.default}
            hint={t.defaultHint}
            defaultValue={r.defaultSantim === null ? "" : santimToEtbInput(r.defaultSantim)}
            error={errors.default}
          />
          <Input
            {...field}
            id="price-min"
            name="min"
            label={t.min}
            requiredMark
            required
            defaultValue={santimToEtbInput(r.minSantim)}
            error={errors.min}
          />
          <Input
            {...field}
            id="price-max"
            name="max"
            label={t.max}
            requiredMark
            required
            defaultValue={santimToEtbInput(r.maxSantim)}
            error={errors.max}
          />
        </div>
      )}
    </SettingsForm>
  );
}
