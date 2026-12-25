"use client";

import { ADMIN_TEXT } from "@/lib/constants";
import { setRequireTwoFactor, signOutAdmin } from "@/lib/services/admin-settings-actions";
import { ConfirmButton, ConfirmSwitch } from "./confirm-controls";

const t = ADMIN_TEXT.settings.security;
const a = ADMIN_TEXT.settings.admins;

export function TwoFactorSwitch({ required, canTurnOn, without }: { required: boolean; canTurnOn: boolean; without: number }) {
  return (
    <ConfirmSwitch
      id="require-2fa"
      label={t.switch}
      checked={required}
      // Turning it off always works. The database refuses turning it on from a session without it.
      disabled={!required && !canTurnOn}
      on={{ title: t.onTitle, text: t.onText(without), label: t.turnOn, danger: true }}
      off={{ title: t.offTitle, text: t.offText, label: t.turnOff, danger: true }}
      action={setRequireTwoFactor}
    />
  );
}

export function SignOutButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmButton
      variant="danger"
      ariaLabel={`${a.signOut}: ${name}`}
      ask={{ title: a.signOutTitle(name), text: a.signOutText, label: a.signOut, danger: true }}
      action={() => signOutAdmin(id)}
    >
      {a.signOut}
    </ConfirmButton>
  );
}
