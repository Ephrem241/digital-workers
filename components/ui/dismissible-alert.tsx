"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { UI_TEXT } from "@/lib/constants";
import { Alert, type AlertProps } from "./alert";
import { IconButton } from "./icon-button";

export type DismissibleAlertProps = Omit<AlertProps, "action"> & {
  onDismiss?: () => void;
  /** Design system page only: show the dismiss button's focus look. */
  forceState?: "focus";
};

/** An Alert with a close button that hides it. */
export function DismissibleAlert({ onDismiss, forceState, ...props }: DismissibleAlertProps) {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  return (
    <Alert
      {...props}
      action={
        <IconButton
          label={UI_TEXT.dismiss}
          tone="ghost"
          size="sm"
          forceState={forceState}
          onClick={() => {
            setOpen(false);
            onDismiss?.();
          }}
        >
          <X />
        </IconButton>
      }
    />
  );
}
