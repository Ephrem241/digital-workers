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
  /** Design system page only: show the focus look without focusing. */
  forceState?: "focus";
};

export function Switch({
  id,
  label,
  checked,
  defaultChecked = false,
  onCheckedChange,
  disabled = false,
  hideLabel = false,
  forceState,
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
        data-state={forceState}
        // 44px tall hit area around a 24px track.
        className="group inline-flex h-11 items-center rounded-full disabled:cursor-not-allowed disabled:opacity-50 data-[state=focus]:outline-2 data-[state=focus]:outline-offset-2 data-[state=focus]:outline-green"
      >
        <span
          className={cn(
            "relative inline-flex h-6 w-11 items-center rounded-full transition-[background-color,box-shadow] duration-150",
            on ? "bg-green shadow-glow-green" : "bg-border group-hover:bg-subtle",
          )}
        >
          <span
            className={cn(
              "inline-block size-5 rounded-full bg-white shadow-md transition-transform duration-150",
              on ? "translate-x-5.5" : "translate-x-0.5",
            )}
          />
        </span>
      </button>
      <span
        id={`${id}-label`}
        className={cn("text-small font-medium text-navy", hideLabel && "sr-only")}
      >
        {label}
      </span>
    </div>
  );
}
