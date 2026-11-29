"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type SwitchProps = {
  id: string;
  label: string;
  /** Controlled value. Omit to let the switch manage its own state. */
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  hideLabel?: boolean;
};

export function Switch({
  id,
  label,
  checked,
  defaultChecked = false,
  onCheckedChange,
  disabled = false,
  hideLabel = false,
}: SwitchProps) {
  const [internal, setInternal] = useState(defaultChecked);
  const on = checked ?? internal;

  function toggle() {
    const next = !on;
    if (checked === undefined) setInternal(next);
    onCheckedChange?.(next);
  }

  return (
    <div className="inline-flex items-center gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-label`}
        disabled={disabled}
        onClick={toggle}
        // 44px tall hit area around a 28px track.
        className="group inline-flex h-11 items-center disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          className={cn(
            "relative inline-flex h-7 w-12 items-center rounded-full border-2 transition-colors",
            on ? "border-green bg-green" : "border-subtle bg-surface-muted",
          )}
        >
          <span
            className={cn(
              "inline-block size-5 rounded-full bg-white shadow-sm transition-transform",
              on ? "translate-x-5.5" : "translate-x-0.5",
            )}
          />
        </span>
      </button>
      <span
        id={`${id}-label`}
        className={cn("text-small font-medium text-text", hideLabel && "sr-only")}
      >
        {label}
      </span>
    </div>
  );
}
