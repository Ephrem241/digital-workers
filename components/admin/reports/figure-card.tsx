import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { Sparkline } from "@/components/admin/charts/sparkline";
import { changeOf, type MaybePair } from "@/lib/admin-reports";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.reports;

/** "↑ 20% vs previous period". The arrow and the words carry the direction, not the colour. */
export function ChangeLine({ pair }: { pair: MaybePair }) {
  const change = changeOf(pair);
  if (change === null) return <span className="text-caption text-muted">{t.nothingBefore}</span>;
  const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : Minus;
  const words = ADMIN_TEXT.dashboard.cards;
  const size = Math.abs(change);
  return (
    <span className="text-caption text-text">
      <span aria-hidden="true" className="flex flex-wrap items-center gap-x-1">
        <span className={cn("inline-flex items-center gap-0.5 font-bold tabular-nums", change > 0 ? "text-green-700" : change < 0 ? "text-error" : "text-navy")}>
          <Icon className="size-3.5" />
          {size.toLocaleString("en-US")}%
        </span>
        {t.vsPrevious}
      </span>
      <span className="sr-only">{change > 0 ? words.up(size) : change < 0 ? words.down(size) : words.same}</span>
    </span>
  );
}

export type FigureCardProps = {
  label: string;
  value: string;
  icon: ReactNode;
  iconClass: string;
  /** This period against the one before. Leave out when nothing is compared. */
  pair?: MaybePair;
  /** What the figure means, in one line. */
  note?: string;
  /** The shape over the period, with its colour. */
  line?: { values: readonly number[]; className: string };
};

/** One figure: icon, name, value, change and shape. */
export function FigureCard({ label, value, icon, iconClass, pair, note, line }: FigureCardProps) {
  return (
    <li className="flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-card border border-border bg-surface p-4 shadow-sm">
      <div className="flex min-w-0 items-start gap-4">
        <span aria-hidden="true" className={cn("shrink-0 [&_svg]:size-10 lg:[&_svg]:size-9 xl:[&_svg]:size-11", iconClass)}>
          {icon}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-small text-text">{label}</span>
          <span className={cn("font-bold break-words text-navy tabular-nums", value.length > 11 ? "text-h4" : "text-h3")}>{value}</span>
        </div>
      </div>
      {note && <p className="text-caption text-muted">{note}</p>}
      {(pair || line) && (
        <div className="flex items-end justify-between gap-3">
          {pair && <ChangeLine pair={pair} />}
          {line && (
            <div className={cn("-mr-4 -mb-4 ml-auto w-2/5 shrink-0", line.className)}>
              <Sparkline values={line.values} className="h-10" />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function FigureGrid({ cards, className }: { cards: readonly FigureCardProps[]; className?: string }) {
  return (
    <ul aria-label={t.figures.label} className={cn("grid grid-cols-1 gap-4 min-[30rem]:grid-cols-2 lg:gap-5", className ?? "lg:grid-cols-3")}>
      {cards.map((c) => (
        <FigureCard key={c.label} {...c} />
      ))}
    </ul>
  );
}
