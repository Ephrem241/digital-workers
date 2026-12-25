import type { ReactNode } from "react";
import type { ChartView, Metric, SeriesPoint } from "@/lib/admin-dashboard";
import { ADMIN_TEXT } from "@/lib/constants";
import { TrendChart, type TrendTab } from "./trend-chart";

const t = ADMIN_TEXT.dashboard.analytics;

/** The dashboard's chart: a tab for each figure this role may see. */
export function AnalyticsChart({
  series,
  metrics,
  ...chart
}: {
  heading: ReactNode;
  series: readonly SeriesPoint[];
  metrics: readonly Metric[];
  view: ChartView;
  period: string;
  viewControl: ReactNode;
}) {
  const tabs = metrics.map((m): TrendTab => {
    const points = series.map((p) => ({ date: p.date, value: p[m] ?? 0 }));
    return {
      key: m,
      label: t.metrics[m],
      series: t.series[m],
      empty: t.empty[m],
      unit: m === "revenue" ? "etb" : "count",
      points,
      total: { label: t.total, value: points.reduce((n, p) => n + p.value, 0) },
    };
  });
  return <TrendChart tabs={tabs} tabsLabel={t.metricLabel} {...chart} />;
}
