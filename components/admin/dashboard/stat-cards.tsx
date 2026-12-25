import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, BadgeCheck, Ban, Banknote, Clock, KeyRound, Minus, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { Sparkline } from "@/components/admin/charts/sparkline";
import { percentChange, type AdminDashboard, type Figure, type Metric } from "@/lib/admin-dashboard";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.dashboard.cards;
const whole = (n: number) => n.toLocaleString("en-US");

type Tone = "green" | "info" | "accent";

/*
 * Navy text on the blue and amber tints: the bright colours fail as text.
 * The arrow and its words carry the direction, not the colour.
 */
const TONES: Record<Tone, { icon: string; line: string; badge: string; card: string }> = {
  green: { icon: "bg-green-50 text-green", line: "text-green", badge: "bg-green-50 text-green-700", card: "bg-surface" },
  info: { icon: "bg-navy-50 text-info", line: "text-info", badge: "bg-navy-50 text-navy", card: "bg-surface" },
  accent: { icon: "bg-surface text-accent", line: "text-accent", badge: "bg-surface text-navy", card: "bg-warning-50" },
};

export function ChangeBadge({ figure, tone }: { figure: Figure; tone: Tone }) {
  const change = percentChange(figure.current, figure.previous);
  if (change === null) return null;
  const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : Minus;
  const size = Math.abs(change);
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-small font-bold", TONES[tone].badge)}>
      <Icon aria-hidden="true" className="size-4" />
      <span aria-hidden="true" className="tabular-nums">{whole(size)}%</span>
      <span className="sr-only">{change > 0 ? t.up(size) : change < 0 ? t.down(size) : t.same}</span>
    </span>
  );
}

const cardClass = "rounded-card border border-border shadow-sm";
const linkClass = "transition-[border-color,box-shadow] hover:border-green hover:shadow-md";

function MainCard({
  label,
  value,
  icon,
  tone,
  href,
  foot,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  tone: Tone;
  href: string;
  foot: ReactNode;
}) {
  return (
    <Link href={href} className={cn(cardClass, linkClass, "flex h-full flex-col justify-between gap-3 overflow-hidden p-4", TONES[tone].card)}>
      <span className="flex items-center gap-3 xl:gap-2.5">
        <span aria-hidden="true" className={cn("inline-flex size-14 shrink-0 items-center justify-center rounded-full xl:size-10 [&_svg]:size-7 xl:[&_svg]:size-5.5", TONES[tone].icon)}>
          {icon}
        </span>
        <span className="flex min-w-0 flex-col">
          {/* Long amounts drop one size, so "ETB 1,245,000" stays on one line. */}
          <span className={cn("font-bold break-words text-navy tabular-nums", value.length > 11 ? "text-h4" : "text-h3")}>{value}</span>
          <span className="text-small text-text">{label}</span>
        </span>
      </span>
      {foot}
    </Link>
  );
}

function Trend({ figure, tone, values }: { figure: Figure; tone: Tone; values: readonly number[] }) {
  return (
    <span className="flex min-h-12 items-end justify-between gap-3">
      <ChangeBadge figure={figure} tone={tone} />
      <span className={cn("ml-auto block w-3/5", TONES[tone].line)}>
        <Sparkline values={values} />
      </span>
    </span>
  );
}

/** The four main totals. A card the role may not see is simply not there. */
export function MainStats({ dashboard: d }: { dashboard: AdminDashboard }) {
  const line = (metric: Metric) => d.series.map((p) => p[metric] ?? 0);
  const cards = [
    d.workers && {
      key: "workers",
      node: (
        <MainCard
          label={t.workers}
          value={whole(d.workers.total)}
          icon={<UsersRound />}
          tone="green"
          href={ROUTES.adminWorkers}
          foot={<Trend figure={d.workers} tone="green" values={line("workers")} />}
        />
      ),
    },
    d.workers && {
      key: "verified",
      node: (
        <MainCard
          label={t.verified}
          value={whole(d.workers.verified)}
          icon={<ShieldCheck />}
          tone="green"
          href={`${ROUTES.adminWorkers}?status=verified`}
          foot={
            // Past verifications were never recorded, so there is no trend to draw.
            d.workers.total > 0 && (
              <span className="flex min-h-12 items-end text-small text-text">
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck aria-hidden="true" className="size-4 text-green" />
                  {t.verifiedShare(Math.round((d.workers.verified / d.workers.total) * 100))}
                </span>
              </span>
            )
          }
        />
      ),
    },
    d.customers && {
      key: "customers",
      node: (
        <MainCard
          label={t.customers}
          value={whole(d.customers.total)}
          icon={<UserRound />}
          tone="info"
          href={ROUTES.adminCustomers}
          foot={<Trend figure={d.customers} tone="info" values={line("customers")} />}
        />
      ),
    },
    d.revenue && {
      key: "revenue",
      node: (
        <MainCard
          label={t.revenue}
          value={formatEtb(d.revenue.total)}
          icon={<Banknote />}
          tone="accent"
          href={ROUTES.adminPayments}
          foot={<Trend figure={d.revenue} tone="accent" values={line("revenue")} />}
        />
      ),
    },
    // With one main card (Finance Admin), purchases stand beside it at full size.
    !d.workers &&
      d.purchases && {
        key: "purchases",
        node: (
          <MainCard
            label={t.purchases}
            value={whole(d.purchases.total)}
            icon={<KeyRound />}
            tone="green"
            href={ROUTES.adminPayments}
            foot={<Trend figure={d.purchases} tone="green" values={line("purchases")} />}
          />
        ),
      },
  ].filter((c) => !!c);

  return (
    <ul
      aria-label={t.label}
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5",
        cards.length === 4 && "xl:grid-cols-4",
        // Three cards: the odd one fills the row at two columns.
        cards.length === 3 && "lg:grid-cols-3 sm:max-lg:[&>li:last-child]:col-span-2",
      )}
    >
      {cards.map((c) => (
        <li key={c.key} className="min-w-0">{c.node}</li>
      ))}
    </ul>
  );
}

/** Pending, suspended and contact purchases: figures an admin acts on. */
export function SmallStats({ dashboard: d }: { dashboard: AdminDashboard }) {
  if (!d.workers) return null;
  const rows = [
    { label: t.pending, value: d.workers.pending, icon: <Clock />, href: `${ROUTES.adminWorkers}?status=pending` },
    { label: t.suspended, value: d.workers.suspended, icon: <Ban />, href: `${ROUTES.adminWorkers}?status=suspended` },
    ...(d.purchases ? [{ label: t.purchases, value: d.purchases.total, icon: <KeyRound />, href: d.revenue ? ROUTES.adminPayments : null }] : []),
  ];
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:gap-5">
      {rows.map((r) => {
        const body = (
          <>
            <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy [&_svg]:size-5">
              {r.icon}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-h4 font-bold text-navy tabular-nums">{whole(r.value)}</span>
              <span className="text-small text-text">{r.label}</span>
            </span>
          </>
        );
        const look = cn(cardClass, "flex h-full items-center gap-3 bg-surface p-4");
        return (
          <li key={r.label} className="min-w-0">
            {r.href ? <Link href={r.href} className={cn(look, linkClass)}>{body}</Link> : <div className={look}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}
