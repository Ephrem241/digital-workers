import type { SalesSlice } from "@/lib/admin-dashboard";
import { ADMIN_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";

/*
 * In this order the three colours stay apart for colour blind readers. Accent
 * has low contrast on white, so the legend always carries name and share.
 */
const COLOURS = [
  { stroke: "stroke-green", dot: "bg-green" },
  { stroke: "stroke-info", dot: "bg-info" },
  { stroke: "stroke-accent", dot: "bg-accent" },
];
const OTHER = { stroke: "stroke-muted", dot: "bg-muted" };

/** Circumference 100, so a slice's length is its percentage. */
const RADIUS = 100 / (2 * Math.PI);
const GAP = 1.2;

export function DonutChart({ slices }: { slices: readonly SalesSlice[] }) {
  const t = ADMIN_TEXT.dashboard.sales;
  const colour = (s: SalesSlice, i: number) => (s.category === null ? OTHER : COLOURS[i]);
  const name = (s: SalesSlice) => s.category ?? t.other;
  const total = slices.reduce((n, s) => n + s.amountSantim, 0);
  const arcs = slices.map((s, i) => ({
    slice: s,
    ...colour(s, i),
    length: (s.amountSantim / total) * 100,
    start: (slices.slice(0, i).reduce((n, x) => n + x.amountSantim, 0) / total) * 100,
  }));
  const gap = slices.length > 1 ? GAP : 0;

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-5">
      <div className="relative size-36 shrink-0">
        {/* The legend beside it is the accessible version. */}
        <svg viewBox="0 0 42 42" aria-hidden="true" focusable="false" className="size-full -rotate-90">
          {arcs.map((a) => (
            <circle
              key={a.start}
              cx="21"
              cy="21"
              r={RADIUS}
              fill="none"
              strokeWidth="8"
              strokeDasharray={`${Math.max(0.4, a.length - gap)} 100`}
              strokeDashoffset={-a.start - gap / 2}
              className={cn(a.stroke, "transition-opacity hover:opacity-80 motion-reduce:transition-none")}
            >
              <title>{`${name(a.slice)}: ${a.slice.percent}%, ${formatEtb(a.slice.amountSantim)}`}</title>
            </circle>
          ))}
        </svg>
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-h4 font-bold text-navy">
          {slices[0].percent}%
        </span>
      </div>
      <ul aria-label={t.chart} className="flex min-w-44 flex-1 flex-col gap-3">
        {slices.map((s, i) => (
          <li key={s.category === null ? "other" : `c-${s.category}`} className="flex items-baseline gap-2.5 text-small">
            <span aria-hidden="true" className={cn("size-3 shrink-0 self-center rounded-full", colour(s, i).dot)} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="break-words text-text">{name(s)}</span>
              <span className="text-caption text-muted tabular-nums">{formatEtb(s.amountSantim)}</span>
            </span>
            <span className="font-bold text-navy tabular-nums">{s.percent}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
