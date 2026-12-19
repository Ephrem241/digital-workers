import { CirclePause, Clock, FileText, ShieldCheck, UsersRound } from "lucide-react";
import type { WorkerCounts } from "@/lib/admin-workers";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** The five totals above the list. Always for all workers, whatever is filtered. */
export function WorkerStats({ counts }: { counts: WorkerCounts }) {
  const t = ADMIN_TEXT.workers.stats;
  const cards = [
    { label: t.total, value: counts.total, icon: <UsersRound />, look: "bg-navy-50 text-navy" },
    { label: t.verified, value: counts.verified, icon: <ShieldCheck />, look: "bg-green-50 text-green" },
    { label: t.pending, value: counts.pending, icon: <Clock />, look: "bg-warning-50 text-accent" },
    { label: t.suspended, value: counts.suspended, icon: <CirclePause />, look: "bg-error-50 text-error" },
    { label: t.drafts, value: counts.drafts, icon: <FileText />, look: "bg-surface-muted text-muted" },
  ];
  return (
    <ul aria-label={t.label} className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-5">
      {cards.map((c, i) => (
        <li
          key={c.label}
          className={cn(
            "flex min-w-0 items-center gap-3 rounded-card border border-border bg-surface p-3.5 shadow-sm sm:p-4",
            // Five cards in two columns: the total takes the first row.
            i === 0 && "max-md:col-span-2",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex size-11 shrink-0 items-center justify-center rounded-full sm:size-13 [&_svg]:size-6 sm:[&_svg]:size-7",
              c.look,
            )}
          >
            {c.icon}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-h3 font-bold text-navy tabular-nums">{c.value.toLocaleString("en-US")}</span>
            <span className="text-small text-text">{c.label}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
