"use client";

import { useState } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GENERAL_LIMITS } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { setMaintenance } from "@/lib/services/admin-settings-actions";
import { ConfirmSwitch } from "./confirm-controls";
import { useSettingAction } from "./use-setting-action";

const t = ADMIN_TEXT.settings.maintenance;

/** The switch saves the typed message too. While it is on, the message can be changed on its own. */
export function MaintenanceForm({ on, message: saved }: { on: boolean; message: string }) {
  const [message, setMessage] = useState(saved);
  const { run, pending, state, error } = useSettingAction();
  const changed = message.trim() !== saved;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <ConfirmSwitch
          id="maintenance"
          label={t.switch}
          checked={on}
          on={{ title: t.turnOnTitle, text: t.turnOnText, label: t.turnOn, danger: true }}
          off={{ title: t.turnOffTitle, text: t.turnOffText, label: t.turnOff }}
          action={(next) => setMaintenance(next, message)}
        />
        <Badge tone={on ? "warning" : "neutral"}>{on ? t.on : t.off}</Badge>
      </div>
      <Input
        id="maintenance-message"
        label={t.message}
        placeholder={t.messagePlaceholder}
        maxLength={GENERAL_LIMITS.messageMax}
        autoComplete="off"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        error={state.fieldErrors?.message}
      />
      {error && !state.fieldErrors && <FormAlert tone="error" title={error} />}
      {on && changed && (
        <Button
          size="md"
          className="self-start"
          loading={pending}
          onClick={() =>
            run(async () => {
              const result = await setMaintenance(true, message);
              return result.status === "success" ? { ...result, message: t.messageSaved } : result;
            })
          }
        >
          {t.saveMessage}
        </Button>
      )}
    </div>
  );
}
