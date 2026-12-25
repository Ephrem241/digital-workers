"use client";

import Link from "next/link";
import { useId } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDisclosure } from "@/components/ui/use-disclosure";
import { periodLabel, rangeHref, RANGES, type KeptParams, type Period } from "@/lib/admin-dashboard";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The date range for every figure, badge and chart on the dashboard. Presets
 * are links and the custom range is a GET form, so the URL keeps the choice.
 */
export function RangePicker({
  period,
  today,
  path,
  keep = {},
}: {
  period: Period;
  today: string;
  path: string;
  /** Other parameters of the page, for example table filters. */
  keep?: KeptParams;
}) {
  const t = ADMIN_TEXT.dashboard.range;
  const panelId = useId();
  const { open, setOpen, rootRef, buttonRef } = useDisclosure();
  const current = period.range === "custom" ? periodLabel(period) : t.presets[period.range];

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t.button(current)}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center gap-3 rounded-control border border-border bg-surface px-4 text-left text-small font-semibold text-navy shadow-sm transition-colors hover:border-green"
      >
        <CalendarDays aria-hidden="true" className="size-5 shrink-0" />
        {current}
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")}
        />
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="absolute top-full left-0 z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-card bg-surface p-2 shadow-card-hover ring-1 ring-border/60 sm:right-0 sm:left-auto"
      >
        <ul className="flex flex-col">
          {RANGES.map((r) => {
            const picked = r === period.range;
            return (
              <li key={r}>
                <Link
                  href={rangeHref(path, r, keep)}
                  scroll={false}
                  aria-current={picked ? "true" : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-3 rounded-control px-3 text-small font-medium",
                    picked ? "bg-green-50 text-green-700" : "text-navy hover:bg-surface-muted",
                  )}
                >
                  {t.presets[r]}
                  {picked && <Check aria-hidden="true" className="size-4" />}
                </Link>
              </li>
            );
          })}
        </ul>
        <form method="get" action={path} className="mt-2 flex flex-col gap-3 border-t border-border px-2 pt-3 pb-2">
          <p className="text-small font-semibold text-navy">{t.custom}</p>
          <input type="hidden" name="range" value="custom" />
          {Object.entries(keep).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <Input id="range-from" name="from" type="date" label={t.from} defaultValue={period.from} min="2000-01-01" max={today} required />
          <Input id="range-to" name="to" type="date" label={t.to} defaultValue={period.to} min="2000-01-01" max={today} required />
          <Button type="submit" variant="navy" size="md">
            {t.apply}
          </Button>
        </form>
      </div>
    </div>
  );
}
