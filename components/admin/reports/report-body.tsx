import type { ReactNode } from "react";
import {
  Ban,
  ChartColumn,
  CircleCheck,
  CircleX,
  Clock,
  CreditCard,
  Eye,
  Heart,
  LayoutGrid,
  MapPin,
  Percent,
  Receipt,
  Repeat,
  ShoppingCart,
  Table2,
  Trophy,
  UserRoundCheck,
  UserRoundPlus,
  UsersRound,
  Wallet,
} from "lucide-react";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { BarList } from "@/components/admin/charts/bar-list";
import { DonutChart } from "@/components/admin/charts/donut-chart";
import { TrendChart, type TrendTab } from "@/components/admin/charts/trend-chart";
import { Panel, PanelEmpty, PanelTitle } from "@/components/admin/dashboard/panel";
import { ViewControl } from "@/components/admin/dashboard/view-control";
import { Card } from "@/components/ui/card";
import { periodLabel, pointLabel, salesSlices, shares, type Period } from "@/lib/admin-dashboard";
import { formatPercent, successRate } from "@/lib/admin-payments";
import {
  averagePerBuyer,
  categoryName,
  categoryTable,
  locationTable,
  providerTable,
  registrationsTable,
  revenueTable,
} from "@/lib/admin-report-tables";
import {
  averageValuePair,
  conversionPair,
  rate,
  reportFilterParams,
  reportHref,
  type CategoryLine,
  type ProviderLine,
  type Report,
  type ReportFigures,
  type ReportFilters,
  type ReportOf,
  type ReportPoint,
  type WorkerLine,
} from "@/lib/admin-reports";
import { ADMIN_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { FigureGrid, type FigureCardProps } from "./figure-card";
import { ReportTable } from "./report-table";

const t = ADMIN_TEXT.reports;
const g = t.figures;
const count = (n: number) => n.toLocaleString("en-US");
const navy = "text-navy";

type Props<R extends Report = Report> = { report: R; period: Period; filters: ReportFilters; path: string };

/** The chosen report, below the tabs and filters (spec 0015). */
export function ReportBody(props: Props & { recent?: ReactNode }) {
  const { report, recent, ...rest } = props;
  switch (report.report) {
    case "overview":
      return <Overview report={report} recent={recent} {...rest} />;
    case "revenue":
      return <Revenue report={report} {...rest} />;
    case "workers":
      return <Workers report={report} {...rest} />;
    case "customers":
      return <Customers report={report} {...rest} />;
    case "categories":
      return <Categories report={report} {...rest} />;
    case "payments":
      return <Payments report={report} {...rest} />;
  }
}

const stack = "flex flex-col gap-5 lg:gap-6";
const isFiltered = (f: ReportFilters) => Boolean(f.category || f.location || f.provider);

/* Cards that several reports share ------------------------------------------ */

const line = (series: readonly ReportPoint[], key: "revenue" | "purchases" | "customers" | "workers", className: string) => ({
  values: series.map((p) => p[key]),
  className,
});
const revenueCard = (f: ReportFigures, series?: readonly ReportPoint[]): FigureCardProps => ({
  label: g.revenue,
  value: formatEtb(f.revenue.current),
  icon: <Wallet />,
  iconClass: "text-green",
  pair: f.revenue,
  line: series && line(series, "revenue", "text-green"),
});
const purchasesCard = (f: ReportFigures, series?: readonly ReportPoint[]): FigureCardProps => ({
  label: g.purchases,
  value: count(f.purchases.current),
  icon: <ShoppingCart />,
  iconClass: "text-info",
  pair: f.purchases,
  line: series && line(series, "purchases", "text-info"),
});
const workersCard = (f: ReportFigures, series?: readonly ReportPoint[]): FigureCardProps => ({
  label: g.workers,
  value: count(f.workers.current),
  icon: <UserRoundPlus />,
  iconClass: navy,
  pair: f.workers,
  line: series && line(series, "workers", navy),
});
function customersCard(f: ReportFigures, filters: ReportFilters, series?: readonly ReportPoint[]): FigureCardProps {
  return {
    label: g.customers,
    value: count(f.customers.current),
    icon: <UsersRound />,
    iconClass: "text-green",
    pair: f.customers,
    note: isFiltered(filters) ? t.filters.notAffected : undefined,
    line: series && line(series, "customers", "text-green"),
  };
}
function averageCard(f: ReportFigures): FigureCardProps {
  const pair = averageValuePair(f);
  return {
    label: g.averageValue,
    value: pair.current === null ? "–" : formatEtb(pair.current),
    icon: <Receipt />,
    iconClass: "text-accent",
    pair,
  };
}
function conversionCard(f: ReportFigures): FigureCardProps {
  const pair = conversionPair(f);
  return {
    label: g.conversion,
    value: formatPercent(pair.current),
    icon: <Percent />,
    iconClass: "text-green",
    note: !f.conversion ? t.explain.conversionProvider : f.viewsSince ? t.explain.conversion : t.explain.noViews,
    pair: pair.current === null ? undefined : pair,
  };
}

/** Since when views were counted, wherever conversion is shown. */
function ViewsNote({ figures: f }: { figures: ReportFigures }) {
  return (
    <p className="text-small text-muted">
      {!f.conversion ? t.explain.conversionProvider : f.viewsSince ? t.explain.viewsSince(pointLabel(f.viewsSince, "day")) : t.explain.noViews}
    </p>
  );
}

/* Chart tabs ---------------------------------------------------------------- */

type SeriesKey = "revenue" | "transactions" | "purchases" | "customers" | "successful" | "failed";
function tab(series: readonly ReportPoint[], key: SeriesKey, label: string = t.chart[key]): TrendTab {
  return {
    key,
    label,
    series: label,
    empty: t.chart.empty[key],
    unit: key === "revenue" ? "etb" : "count",
    points: series.map((p) => ({ date: p.date, value: p[key] })),
    total: { label: t.chart.total, value: series.reduce((n, p) => n + p[key], 0) },
  };
}

function Chart({ title, tabs, period, filters, path }: Omit<Props, "report"> & { title: string; tabs: TrendTab[] }) {
  return (
    <Card role="region" aria-labelledby="chart-title" className="min-w-0">
      <TrendChart
        heading={<PanelTitle id="chart-title" title={title} icon={<ChartColumn className={navy} />} />}
        tabs={tabs}
        tabsLabel={t.chart.metricLabel}
        view={period.view}
        period={periodLabel(period)}
        viewControl={<ViewControl period={period} path={path} keep={reportFilterParams(filters)} />}
      />
    </Card>
  );
}

/* Reports -------------------------------------------------------------------- */

function Overview({ report: r, recent, ...page }: Props<ReportOf<"overview">> & { recent?: ReactNode }) {
  const f = r.figures;
  const slices = salesSlices(r.categories.map((c) => ({ category: c.name, amountSantim: c.revenue })));
  return (
    <div className={stack}>
      <FigureGrid
        cards={[
          revenueCard(f, r.series),
          purchasesCard(f, r.series),
          customersCard(f, page.filters, r.series),
          workersCard(f, r.series),
          averageCard(f),
          conversionCard(f),
        ]}
      />
      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <Chart title={t.chart.title} tabs={[tab(r.series, "revenue"), tab(r.series, "transactions"), tab(r.series, "customers")]} {...page} />
        <Panel id="sales-title" title={t.sales.title} icon={<LayoutGrid className={navy} />}>
          {slices.length === 0 ? <PanelEmpty>{t.sales.empty}</PanelEmpty> : <DonutChart slices={slices} />}
        </Panel>
      </div>
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 xl:grid-cols-[minmax(0,10fr)_minmax(0,9fr)_minmax(0,9fr)]">
        <TopWorkers workers={r.topRevenue} total={f.revenue.current} {...page} />
        <Providers providers={r.providers} />
        {recent && <div className="min-w-0 lg:max-xl:col-span-2 [&>*]:h-full">{recent}</div>}
      </div>
    </div>
  );
}

function TopWorkers({ workers, total, period, filters, path }: Omit<Props, "report"> & { workers: readonly WorkerLine[]; total: number }) {
  const x = t.topWorkers;
  return (
    <Panel
      id="top-workers-title"
      title={x.title}
      icon={<Trophy className={navy} />}
      link={{ href: reportHref(path, period, filters, { report: "workers" }), text: x.viewAll, label: x.viewAllLabel }}
    >
      {workers.length === 0 ? (
        <PanelEmpty>{x.empty}</PanelEmpty>
      ) : (
        <BarList
          label={x.title}
          items={workers.map((w, i) => {
            const share = rate(w.revenue, total) ?? 0;
            return { ...workerItem(w, i), value: formatEtb(w.revenue), share: formatPercent(share), percent: share };
          })}
        />
      )}
    </Panel>
  );
}

function workerItem(w: WorkerLine, i: number) {
  const name = w.name ?? t.deletedWorker;
  return {
    key: w.id ?? "deleted",
    lead: (
      <>
        <span aria-hidden="true" className="w-4 shrink-0 text-center text-h4 font-bold text-navy">{i + 1}</span>
        <WorkerAvatar name={name} photo={w.photoKey} size="ml" />
      </>
    ),
    name,
    note: w.profession,
  };
}

/** Workers ranked by one count. The longest bar is the first one. */
function WorkerRanking({
  id,
  text,
  icon,
  workers,
  by,
}: {
  id: string;
  text: { title: string; empty: string; count: (n: number) => string };
  icon: ReactNode;
  workers: readonly WorkerLine[];
  by: "purchases" | "views" | "favourites";
}) {
  const max = Math.max(1, ...workers.map((w) => w[by]));
  return (
    <Panel id={id} title={text.title} icon={icon}>
      {workers.length === 0 ? (
        <PanelEmpty>{text.empty}</PanelEmpty>
      ) : (
        <BarList label={text.title} items={workers.map((w, i) => ({ ...workerItem(w, i), value: text.count(w[by]), percent: (w[by] / max) * 100 }))} />
      )}
    </Panel>
  );
}

function Providers({ providers }: { providers: readonly ProviderLine[] }) {
  const x = t.providers;
  const tenths = shares(providers.map((p) => p.successful), 1000);
  return (
    <Panel id="providers-title" title={x.title} icon={<CreditCard className={navy} />}>
      {providers.length === 0 ? (
        <PanelEmpty>{x.empty}</PanelEmpty>
      ) : (
        <>
          <p className="text-small text-muted">{x.text}</p>
          <BarList
            label={x.title}
            items={providers.map((p, i) => ({ key: p.code, name: p.name, value: formatPercent(tenths[i] / 10), percent: tenths[i] / 10 }))}
          />
        </>
      )}
    </Panel>
  );
}

function CategoryBars({ id, text, categories, by }: { id: string; text: { title: string; empty: string }; categories: readonly CategoryLine[]; by: "revenue" | "purchases" }) {
  const sold = categories.filter((c) => c[by] > 0).sort((a, b) => b[by] - a[by]);
  const max = sold[0]?.[by] ?? 1;
  const show = (n: number) => (by === "revenue" ? formatEtb(n) : t.mostPurchased.count(n));
  return (
    <Panel id={id} title={text.title} icon={<LayoutGrid className={navy} />}>
      {sold.length === 0 ? (
        <PanelEmpty>{text.empty}</PanelEmpty>
      ) : (
        <BarList label={text.title} items={sold.map((c) => ({ key: c.slug ?? "other", name: categoryName(c), value: show(c[by]), percent: (c[by] / max) * 100 }))} />
      )}
    </Panel>
  );
}

function Revenue({ report: r, ...page }: Props<ReportOf<"revenue">>) {
  const f = r.figures;
  return (
    <div className={stack}>
      <FigureGrid
        className="xl:grid-cols-4"
        cards={[
          { ...revenueCard(f, r.series), note: t.explain.revenue },
          { label: g.previousRevenue, value: formatEtb(f.revenue.previous), icon: <Wallet />, iconClass: navy },
          purchasesCard(f, r.series),
          averageCard(f),
        ]}
      />
      <Chart title={t.chart.title} tabs={[tab(r.series, "revenue"), tab(r.series, "purchases")]} {...page} />
      <Panel id="periods-title" title={t.tables.periods} icon={<Table2 className={navy} />}>
        <ReportTable table={revenueTable(r.series, page.period.view)} caption={t.tables.periods} scroll />
      </Panel>
    </div>
  );
}

function Workers({ report: r }: Props<ReportOf<"workers">>) {
  const f = r.figures;
  return (
    <div className={stack}>
      <FigureGrid className="xl:grid-cols-4" cards={[purchasesCard(f), revenueCard(f), workersCard(f), conversionCard(f)]} />
      <ViewsNote figures={f} />
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 xl:grid-cols-3">
        <WorkerRanking id="purchased-title" text={t.mostPurchased} icon={<ShoppingCart className="text-info" />} workers={r.topPurchased} by="purchases" />
        <WorkerRanking id="viewed-title" text={t.mostViewed} icon={<Eye className="text-green" />} workers={r.topViewed} by="views" />
        <WorkerRanking id="favourited-title" text={t.mostFavourited} icon={<Heart className="text-accent" />} workers={r.topFavourited} by="favourites" />
        <CategoryBars id="popular-title" text={t.popularCategories} categories={r.categories} by="purchases" />
        <Panel id="locations-title" title={t.tables.locations} icon={<MapPin className={navy} />} className="lg:max-xl:col-span-2 xl:col-span-2">
          <ReportTable table={locationTable(r.locations)} caption={t.tables.locations} scroll />
        </Panel>
      </div>
      <p className="text-small text-muted">
        {t.explain.workersListed} {t.explain.favourites}
      </p>
    </div>
  );
}

function Customers({ report: r, ...page }: Props<ReportOf<"customers">>) {
  const c = r.customers;
  const perBuyer = averagePerBuyer(c);
  const most = Math.max(1, ...c.frequency);
  return (
    <div className={stack}>
      <FigureGrid
        className="lg:grid-cols-3 xl:grid-cols-5"
        cards={[
          customersCard(r.figures, page.filters),
          { label: g.active, value: count(c.active.current), icon: <UserRoundCheck />, iconClass: "text-green", note: t.explain.active, pair: c.active },
          { label: g.returning, value: count(c.returning.current), icon: <Repeat />, iconClass: "text-info", note: t.explain.returning, pair: c.returning },
          { label: g.frequency, value: perBuyer === null ? "–" : perBuyer.toLocaleString("en-US"), icon: <ShoppingCart />, iconClass: "text-accent", note: t.explain.frequency(c.buyers.current) },
          { label: g.retention, value: formatPercent(rate(c.retained, c.buyers.previous)), icon: <Percent />, iconClass: "text-green", note: t.explain.retention },
        ]}
      />
      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <Chart title={t.chart.customersTitle} tabs={[tab(r.series, "customers", t.chart.registrations), tab(r.series, "purchases")]} {...page} />
        <Panel id="frequency-title" title={t.frequency.title} icon={<UsersRound className="text-green" />}>
          {c.buyers.current === 0 ? (
            <PanelEmpty>{t.frequency.empty}</PanelEmpty>
          ) : (
            <BarList
              label={t.frequency.title}
              items={c.frequency.map((n, i) => ({ key: String(i), name: t.frequency.bucket[i], value: t.frequency.count(n), percent: (n / most) * 100 }))}
            />
          )}
        </Panel>
      </div>
      <Panel id="registrations-title" title={t.tables.registrations} icon={<Table2 className={navy} />}>
        <ReportTable table={registrationsTable(r.series, page.period.view)} caption={t.tables.registrations} scroll />
      </Panel>
    </div>
  );
}

function Categories({ report: r }: Props<ReportOf<"categories">>) {
  const f = r.figures;
  return (
    <div className={stack}>
      <FigureGrid cards={[revenueCard(f), purchasesCard(f), conversionCard(f)]} />
      <CategoryBars id="category-revenue-title" text={t.categoryRevenue} categories={r.categories} by="revenue" />
      <Panel id="categories-title" title={t.tables.categories} icon={<Table2 className={navy} />}>
        <ViewsNote figures={f} />
        <ReportTable table={categoryTable(r.categories)} caption={t.tables.categories} wide />
      </Panel>
    </div>
  );
}

function Payments({ report: r, ...page }: Props<ReportOf<"payments">>) {
  const c = r.counts;
  const rates: TrendTab = {
    key: "rate",
    label: t.chart.successRate,
    series: t.chart.successRate,
    empty: t.chart.empty.successRate,
    unit: "percent",
    points: r.series.map((p) => ({ date: p.date, value: successRate(p) })),
    total: { label: t.chart.total, value: successRate(c) },
    noValue: t.chart.noValue,
  };
  return (
    <div className={stack}>
      <FigureGrid
        cards={[
          { ...revenueCard(r.figures, r.series), label: g.confirmed, note: t.explain.revenue },
          { label: g.successRate, value: formatPercent(successRate(c)), icon: <Percent />, iconClass: "text-green", note: t.explain.successRate },
          { label: g.successful, value: count(c.successful), icon: <CircleCheck />, iconClass: "text-green", note: c.refunded > 0 ? t.explain.refunded(c.refunded) : undefined },
          { label: g.failed, value: count(c.failed), icon: <CircleX />, iconClass: "text-error" },
          { label: g.cancelled, value: count(c.cancelled), icon: <Ban />, iconClass: "text-muted" },
          { label: g.pending, value: count(c.pending), icon: <Clock />, iconClass: "text-warning" },
        ]}
      />
      <div className="grid gap-5 lg:gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <Chart title={t.chart.paymentsTitle} tabs={[rates, tab(r.series, "successful"), tab(r.series, "failed")]} {...page} />
        <Providers providers={r.providers} />
      </div>
      {r.providers.length > 0 && (
        <Panel id="provider-table-title" title={t.tables.providers} icon={<Table2 className={navy} />}>
          <ReportTable table={providerTable(r.providers)} caption={t.tables.providers} wide />
        </Panel>
      )}
    </div>
  );
}
