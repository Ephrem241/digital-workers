import Link from "next/link";
import { ChartColumn, CreditCard } from "lucide-react";
import { TrendChart, type TrendTab } from "@/components/admin/charts/trend-chart";
import { Panel, PanelEmpty, PanelTitle } from "@/components/admin/dashboard/panel";
import { ViewControl } from "@/components/admin/dashboard/view-control";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { periodLabel, type Period } from "@/lib/admin-dashboard";
import {
  formatPercent,
  PAYMENT_CHECKS,
  paymentFilterParams,
  paymentsHref,
  providerShares,
  readPaymentFilters,
  successRate,
  type PaymentAnalytics,
  type PaymentFilters,
} from "@/lib/admin-payments";
import { ADMIN_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { PaymentStats } from "./payment-stats";

const t = ADMIN_TEXT.payments;

function trendTabs({ series, revenue, counts }: PaymentAnalytics): TrendTab[] {
  const { tabs, series: names, empty, noValue, overall } = t.trends;
  return [
    {
      key: "revenue",
      label: tabs.revenue,
      series: names.revenue,
      empty: empty.revenue,
      unit: "etb",
      points: series.map((p) => ({ date: p.date, value: p.revenue })),
      total: { label: overall, value: revenue.current },
    },
    {
      key: "transactions",
      label: tabs.transactions,
      series: names.transactions,
      empty: empty.transactions,
      unit: "count",
      points: series.map((p) => ({ date: p.date, value: p.transactions })),
      total: { label: overall, value: counts.transactions },
    },
    {
      key: "rate",
      label: tabs.rate,
      series: names.rate,
      empty: empty.rate,
      unit: "percent",
      points: series.map((p) => ({ date: p.date, value: successRate(p) })),
      total: { label: overall, value: successRate(counts) },
      noValue,
    },
  ];
}

/** What needs a person, then the totals, trends and providers of the period (spec 0014). */
export function PaymentFigures({
  analytics,
  period,
  filters,
  path,
}: {
  analytics: PaymentAnalytics;
  period: Period;
  filters: PaymentFilters;
  path: string;
}) {
  const alerts = PAYMENT_CHECKS.filter((check) => analytics.attention[check] > 0);
  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {alerts.map((check) => (
        <Alert key={check} tone="warning" size="sm" title={t.attention[check](analytics.attention[check])}>
          {t.attention.text[check]}{" "}
          <Link
            // These counts cover every date, so the link drops the other filters.
            href={`${paymentsHref(path, period, readPaymentFilters({}), { check })}#transactions`}
            className="font-semibold text-navy underline underline-offset-4"
          >
            {t.attention.link[check]}
          </Link>
        </Alert>
      ))}
      <PaymentStats analytics={analytics} />
      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(17rem,1fr)]">
        <Card role="region" aria-labelledby="trends-title" className="min-w-0">
          <TrendChart
            heading={<PanelTitle id="trends-title" title={t.trends.title} icon={<ChartColumn className="text-navy" />} />}
            tabs={trendTabs(analytics)}
            tabsLabel={t.trends.metricLabel}
            view={period.view}
            period={periodLabel(period)}
            viewControl={<ViewControl period={period} path={path} keep={paymentFilterParams(filters)} />}
          />
        </Card>
        <Providers providers={analytics.providers} />
      </div>
    </div>
  );
}

/** Each provider's share of the successful payments, with the revenue it brought. */
function Providers({ providers }: { providers: PaymentAnalytics["providers"] }) {
  const p = t.providers;
  return (
    <Panel id="providers-title" title={p.title} icon={<CreditCard className="text-navy" />}>
      {providers.length === 0 ? (
        <PanelEmpty>{p.none}</PanelEmpty>
      ) : (
        <>
          <p className="text-small text-muted">{p.text}</p>
          <ul className="flex flex-col divide-y divide-border">
            {providerShares(providers).map((x) => (
              <li key={x.code} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                <span className="flex items-baseline justify-between gap-3 text-small text-navy">
                  <span className="min-w-0 font-medium break-words">{x.name}</span>
                  <span className="font-bold tabular-nums">{formatPercent(x.percent)}</span>
                </span>
                <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-navy-50">
                  <span className="block h-full rounded-full bg-green" style={{ width: `${x.percent}%` }} />
                </span>
                <span className="text-caption text-muted">
                  {[p.count(x.successful), formatEtb(x.revenue), !x.enabled && p.off, x.mode === "test" && p.test]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

const block = "rounded-card bg-surface";

/** Placeholder shaped like the cards, the chart and the providers. */
export function PaymentFiguresSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className="flex animate-pulse flex-col gap-5 motion-reduce:animate-none lg:gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={`h-40 ${block} ${i === 0 ? "max-md:col-span-2" : ""}`} />
        ))}
      </div>
      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(17rem,1fr)]">
        <div className={`h-120 ${block}`} />
        <div className={`h-120 max-xl:h-48 ${block}`} />
      </div>
    </div>
  );
}
