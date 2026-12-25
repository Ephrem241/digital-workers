"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import {
  axisLabel,
  axisTicks,
  compactNumber,
  labelIndexes,
  pointLabel,
  type ChartView,
} from "@/lib/admin-dashboard";
import { formatPercent } from "@/lib/admin-payments";
import { ADMIN_TEXT } from "@/lib/constants";
import { formatEtb, SANTIM_PER_BIRR } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { AreaPath } from "./area-path";

const t = ADMIN_TEXT.dashboard.analytics;

/** One tab: a figure over time. */
export type TrendTab = {
  key: string;
  /** Short name on the tab. */
  label: string;
  /** Full name, for the table and screen readers. */
  series: string;
  /** Shown instead of the chart when there is nothing to draw. */
  empty: string;
  /** Amounts are in santim; percentages run from 0 to 100. */
  unit: "etb" | "count" | "percent";
  /** null leaves a gap: there was nothing to measure. */
  points: readonly { date: string; value: number | null }[];
  /** The last row of the table. */
  total: { label: string; value: number | null };
  /** Says why a point has no value. */
  noValue?: string;
};

function show({ unit, noValue = "–" }: Pick<TrendTab, "unit" | "noValue">, value: number | null): string {
  if (value === null) return noValue;
  if (unit === "etb") return formatEtb(value);
  return unit === "percent" ? formatPercent(value) : value.toLocaleString("en-US");
}

/**
 * One figure over time, with a tab for each figure. The tab is held here
 * because every series is already loaded; the date range and the step are in
 * the URL (`viewControl` holds those links). `heading` sits beside the tabs.
 */
export function TrendChart({
  heading,
  tabs,
  tabsLabel,
  view,
  period,
  viewControl,
}: {
  heading: ReactNode;
  tabs: readonly TrendTab[];
  tabsLabel: string;
  view: ChartView;
  /** "18 November 2026 to 17 December 2026". */
  period: string;
  viewControl: ReactNode;
}) {
  const [picked, setPicked] = useState(tabs[0].key);
  const tab = tabs.find((x) => x.key === picked) ?? tabs[0];
  // Nothing at all is empty. A success rate of 0% is a real value.
  const empty = tab.points.every((p) => p.value === null || (tab.unit !== "percent" && p.value === 0));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {heading}
        <div
          role="group"
          aria-label={tabsLabel}
          className="flex rounded-full border max-sm:w-full border-border bg-surface p-1 shadow-sm"
        >
          {tabs.map((x) => (
            <button
              key={x.key}
              type="button"
              aria-pressed={x.key === tab.key}
              onClick={() => setPicked(x.key)}
              className={cn(
                "inline-flex h-9 items-center justify-center rounded-full text-small font-semibold transition-colors max-sm:flex-1 max-sm:px-1 max-sm:text-caption sm:px-4 pointer-coarse:min-h-11",
                x.key === tab.key ? "bg-green text-white" : "text-navy hover:bg-surface-muted",
              )}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex sm:justify-end">{viewControl}</div>

      {empty ? (
        <p className="flex min-h-64 items-center justify-center rounded-control bg-surface-muted px-4 text-center text-text">
          {tab.empty}
        </p>
      ) : (
        // The key resets the highlighted point when the data changes.
        <Plot key={`${tab.key}-${view}-${period}`} tab={tab} view={view} period={period} />
      )}

      <details className="group">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-small font-semibold text-green-700 underline-offset-4 hover:underline">
          {t.table}
        </summary>
        {/* Focusable so keyboard users can scroll it. */}
        <div tabIndex={0} role="region" aria-label={`${tab.series}, ${period}`} className="mt-2 max-h-72 overflow-y-auto rounded-control border border-border">
          <table className="w-full text-small">
            <thead className="sticky top-0 bg-surface-muted text-navy">
              <tr>
                <th scope="col" className="px-4 py-2 text-left font-semibold">{t.period}</th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">{tab.series}</th>
              </tr>
            </thead>
            <tbody>
              {tab.points.map((p) => (
                <tr key={p.date} className="border-t border-border">
                  <th scope="row" className="px-4 py-2 text-left font-normal text-text">{pointLabel(p.date, view)}</th>
                  <td className="px-4 py-2 text-right text-navy tabular-nums">{show(tab, p.value)}</td>
                </tr>
              ))}
              <tr className="border-t border-border font-semibold text-navy">
                <th scope="row" className="px-4 py-2 text-left">{tab.total.label}</th>
                <td className="px-4 py-2 text-right tabular-nums">{show(tab, tab.total.value)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function Plot({ tab, view, period }: { tab: TrendTab; view: ChartView; period: string }) {
  const id = useId();
  const { points, unit } = tab;
  const values = points.map((p) => p.value);
  const [active, setActive] = useState<number | null>(null);
  const last = points.length - 1;

  // Revenue is drawn in birr, so the axis steps are round birr amounts.
  const scale = unit === "etb" ? SANTIM_PER_BIRR : 1;
  const ticks = unit === "percent" ? [0, 25, 50, 75, 100] : axisTicks(Math.max(...values.map((v) => v ?? 0)) / scale, true);
  const max = ticks[ticks.length - 1] * scale;

  const x = (i: number) => (last === 0 ? 50 : (i / last) * 100);
  const y = (v: number) => 100 - (v / max) * 100;
  const labels = labelIndexes(points.length, 5);

  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setActive(Math.round(ratio * last));
  };
  const onKey = (e: KeyboardEvent) => {
    const from = active ?? last;
    const next = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[e.key];
    if (e.key === "Escape") setActive(null);
    if (next === undefined) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, next)));
  };

  const shown = active ?? last;
  const point = points[shown];
  // A point without a value shows its tooltip halfway up.
  const tipY = point.value === null ? 50 : y(point.value);

  return (
    <div className="flex gap-3">
      <div aria-hidden="true" className="relative w-9 shrink-0 text-right text-caption text-muted">
        {ticks.map((tick) => (
          <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - (tick * scale) / max) * 16}rem` }}>
            {compactNumber(tick)}
            {unit === "percent" && "%"}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1 pb-8">
        {/* A slider is the one role that lets screen readers step through values with the arrow keys. */}
        <div
          role="slider"
          tabIndex={0}
          aria-label={t.chart(tab.series, period)}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={shown}
          aria-valuetext={`${pointLabel(point.date, view)}: ${show(tab, point.value)}`}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setActive(null)}
          onFocus={(e) => e.currentTarget.matches(":focus-visible") && setActive((a) => a ?? last)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
          className="relative h-64 touch-pan-y rounded-sm border-b border-l border-border focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-green"
        >
          {ticks.slice(1).map((tick) => (
            <span
              key={tick}
              aria-hidden="true"
              className="absolute inset-x-0 border-t border-border/70"
              style={{ top: `${y(tick * scale)}%` }}
            />
          ))}
          {labels.map((i) => (
            <span key={i} aria-hidden="true" className="absolute inset-y-0 border-l border-border/70" style={{ left: `${x(i)}%` }} />
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
            className="absolute inset-0 size-full overflow-visible text-green"
          >
            <AreaPath id={id} values={values} max={max} />
          </svg>
          {points.map((p, i) => {
            if (p.value === null) return null;
            // On long periods only a point between two gaps gets a dot: it has no line.
            const alone = (i === 0 || values[i - 1] === null) && (i === last || values[i + 1] === null);
            if (points.length > 31 && !(alone && last > 0)) return null;
            return (
              <span
                key={p.date}
                aria-hidden="true"
                className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-green sm:size-2"
                style={{ left: `${x(i)}%`, top: `${y(p.value)}%` }}
              />
            );
          })}
          {active !== null && (
            <span aria-hidden="true" className="absolute inset-y-0 border-l border-dashed border-green/60" style={{ left: `${x(active)}%` }} />
          )}
          {point.value !== null && (
            <span
              aria-hidden="true"
              className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-green bg-surface"
              style={{ left: `${x(shown)}%`, top: `${y(point.value)}%` }}
            />
          )}
          {active !== null && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute z-10 flex flex-col rounded-control border border-border bg-surface px-3 py-2 shadow-md"
              style={{
                left: `${x(active)}%`,
                top: `${tipY}%`,
                // Slides from fully right of the point to fully left, so it stays inside; below the point near the top.
                transform: `translate(-${x(active)}%, ${tipY < 35 ? "1rem" : "calc(-100% - 1rem)"})`,
              }}
            >
              <span className="text-caption whitespace-nowrap text-muted">{pointLabel(point.date, view)}</span>
              <span className="text-small font-bold whitespace-nowrap text-navy tabular-nums">{show(tab, point.value)}</span>
            </span>
          )}
          {labels.map((i) => (
            <span
              key={i}
              aria-hidden="true"
              className={cn(
                "absolute top-full mt-2 text-caption whitespace-nowrap text-muted",
                // Every other label on phones, so they never touch.
                labels.length > 3 && labels.indexOf(i) % 2 === 1 && "max-sm:hidden",
              )}
              style={{ left: `${x(i)}%`, transform: `translateX(-${x(i)}%)` }}
            >
              {axisLabel(points[i].date, view)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
