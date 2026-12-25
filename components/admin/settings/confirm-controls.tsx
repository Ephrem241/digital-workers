"use client";

import { useState, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Switch } from "@/components/ui/switch";
import type { AdminFormState } from "@/lib/admin";
import { useSettingAction } from "./use-setting-action";

export type ConfirmText = { title: string; text: ReactNode; label: string; danger?: boolean };

/** The question, the work and its error. Render it while it is open. */
export function ActionDialog({
  ask,
  action,
  onClose,
}: {
  ask: ConfirmText;
  action: () => Promise<AdminFormState>;
  onClose: () => void;
}) {
  const { run, pending, error } = useSettingAction();
  return (
    <ConfirmDialog
      title={ask.title}
      description={ask.text}
      confirmLabel={ask.label}
      danger={ask.danger}
      pending={pending}
      error={error}
      onConfirm={() => run(action, onClose)}
      onClose={onClose}
    />
  );
}

/** A switch that asks before it changes. It moves only after the server saved it. */
export function ConfirmSwitch({
  id,
  label,
  hideLabel,
  checked,
  disabled,
  on,
  off,
  action,
}: {
  id: string;
  label: string;
  hideLabel?: boolean;
  checked: boolean;
  disabled?: boolean;
  /** Asked before turning on, and before turning off. */
  on: ConfirmText;
  off: ConfirmText;
  action: (next: boolean) => Promise<AdminFormState>;
}) {
  const [asking, setAsking] = useState<boolean | null>(null);
  return (
    <>
      <Switch id={id} label={label} hideLabel={hideLabel} checked={checked} disabled={disabled} onCheckedChange={setAsking} />
      {asking !== null && (
        <ActionDialog ask={asking ? on : off} action={() => action(asking)} onClose={() => setAsking(null)} />
      )}
    </>
  );
}

export function ConfirmButton({
  children,
  icon,
  ask,
  action,
  variant = "outline",
  ariaLabel,
}: {
  children: string;
  icon?: ReactNode;
  ask: ConfirmText;
  action: () => Promise<AdminFormState>;
  variant?: ButtonVariant;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant={variant} leadingIcon={icon} aria-label={ariaLabel} onClick={() => setOpen(true)}>
        {children}
      </Button>
      {open && <ActionDialog ask={ask} action={action} onClose={() => setOpen(false)} />}
    </>
  );
}
