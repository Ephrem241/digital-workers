import type { ReactNode } from "react";

export type BarItem = {
  key: string;
  /** Before the name, for example a rank or a photo. Decorative. */
  lead?: ReactNode;
  name: ReactNode;
  /** A second line under the name. */
  note?: string;
  /** The value in words, always shown: the bar only repeats it. */
  value: string;
  /** A second value, for example a share. */
  share?: string;
  /** Length of the bar, 0 to 100. */
  percent: number;
};

/** Ranked amounts as bars of one colour, largest first. The text is the accessible version. */
export function BarList({ items, label }: { items: readonly BarItem[]; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-col divide-y divide-border">
      {items.map((x) => (
        <li key={x.key} className="flex min-w-0 items-center gap-3 py-3 first:pt-0 last:pb-0">
          {x.lead}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-start justify-between gap-3 text-small">
              <div className="flex min-w-0 flex-col">
                <span className="font-semibold break-words text-navy">{x.name}</span>
                {x.note && <span className="break-words text-text">{x.note}</span>}
              </div>
              <div className="flex shrink-0 flex-col items-end tabular-nums">
                <span className="font-semibold text-navy">{x.value}</span>
                {x.share && <span className="text-text">{x.share}</span>}
              </div>
            </div>
            <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-navy-50">
              <span className="block h-full rounded-full bg-green" style={{ width: `${Math.min(100, Math.max(0, x.percent))}%` }} />
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
