"use client";

import type { ReactNode } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { ADMIN_TEXT } from "@/lib/constants";
import { Button } from "./button";
import { Dialog } from "./dialog";

/** "Are you sure?" with Cancel and one action. Fields go in `children`. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = ADMIN_TEXT.workerActions.cancel,
  pendingLabel = ADMIN_TEXT.workerActions.pending,
  danger = false,
  pending = false,
  error,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  pendingLabel?: string;
  /** For actions that take something away. */
  danger?: boolean;
  pending?: boolean;
  /** Why the last try failed. */
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog
      title={title}
      description={description}
      busy={pending}
      onClose={onClose}
      onSubmit={onConfirm}
      actions={
        <>
          <Button variant="ghost" size="md" onClick={onClose} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button type="submit" variant={danger ? "danger" : "primary"} size="md" loading={pending}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {error && <FormAlert tone="error" title={error} />}
    </Dialog>
  );
}
