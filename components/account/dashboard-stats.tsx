import type { ReactNode } from "react";
import { Heart, ShoppingCart, UsersRound, Wallet } from "lucide-react";
import { ACCOUNT_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { getMyDashboardSummary } from "@/lib/services/account";
import { cn } from "@/lib/utils";
import { ListError } from "./list-states";

const t = ACCOUNT_TEXT.overview.stats;

type Tile = { key: string; label: string; icon: ReactNode; tint: string };

const TILES: readonly Tile[] = [
  { key: "contacts", label: t.contacts, icon: <UsersRound className="fill-current text-info" />, tint: "bg-info-50" },
  { key: "saved", label: t.saved, icon: <Heart className="fill-current text-green" />, tint: "bg-green-50" },
  { key: "purchases", label: t.purchases, icon: <ShoppingCart className="text-accent" />, tint: "bg-warning-50" },
  { key: "spent", label: t.spent, icon: <Wallet className="fill-green-100 text-green" />, tint: "bg-green-50" },
];

const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-4";

/** The four real figures, counted by the database (get_my_dashboard_summary). */
export async function DashboardStats() {
  const result = await getMyDashboardSummary();
  if (result.kind !== "ok") {
    return (
      <div className="flex flex-col gap-3">
        <StatGrid values={null} />
        <ListError />
      </div>
    );
  }
  const s = result.summary;
  return (
    <StatGrid
      values={{
        contacts: String(s.contacts),
        saved: String(s.saved),
        purchases: String(s.purchases),
        spent: formatEtb(s.spentSantim),
      }}
    />
  );
}

function StatGrid({ values }: { values: Record<string, string> | null }) {
  return (
    <ul aria-label={ACCOUNT_TEXT.overview.statsLabel} className={GRID}>
      {TILES.map((tile) => (
        <li key={tile.key} className={cn("flex items-center gap-4 rounded-card p-5 shadow-card ring-1 ring-border/50", tile.tint)}>
          <span aria-hidden="true" className="[&_svg]:size-10">
            {tile.icon}
          </span>
          <p className="flex min-w-0 flex-col">
            <span className="text-h2 leading-tight font-extrabold text-navy tabular-nums">
              {values ? values[tile.key] : <span aria-label={t.unknown}>—</span>}
            </span>
            <span className="text-body text-text">{tile.label}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

export function DashboardStatsSkeleton() {
  return (
    <div aria-busy="true" aria-label={ACCOUNT_TEXT.overview.statsLabel} className={GRID}>
      {TILES.map((tile) => (
        <div key={tile.key} aria-hidden="true" className={cn("flex h-24 items-center gap-4 rounded-card p-5", tile.tint)}>
          <span className="size-10 animate-pulse rounded-full bg-surface/70 motion-reduce:animate-none" />
          <span className="flex flex-col gap-2">
            <span className="h-7 w-16 animate-pulse rounded-md bg-surface/70 motion-reduce:animate-none" />
            <span className="h-4 w-28 animate-pulse rounded-md bg-surface/70 motion-reduce:animate-none" />
          </span>
        </div>
      ))}
    </div>
  );
}
