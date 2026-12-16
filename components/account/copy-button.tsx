"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Copies `value` to the clipboard and says so in a live region, so screen
 * reader users hear the result. If the browser refuses, it says how to copy
 * by hand instead.
 */
export function CopyButton({
  value,
  label,
  ariaLabel,
  copiedText,
  failedText,
  className,
}: {
  value: string;
  /** Visible text, for example "Copy". */
  label: string;
  /** Full accessible name, for example "Copy Selam A.'s phone number". */
  ariaLabel: string;
  copiedText: string;
  failedText: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [state]);

  const Icon = state === "copied" ? Check : Copy;
  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setState("copied");
          } catch {
            setState("failed");
          }
        }}
        className={cn(
          "relative inline-flex h-9 items-center gap-1.5 rounded-full border border-green px-3.5 text-small font-semibold text-green-700 transition-colors hover:bg-green-50",
          "before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']",
          className,
        )}
      >
        <Icon aria-hidden="true" className="size-4" />
        {label}
      </button>
      <span role="status" className={state === "failed" ? "basis-full text-caption text-error" : "sr-only"}>
        {state === "copied" ? copiedText : state === "failed" ? failedText : ""}
      </span>
    </>
  );
}
