"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent } from "react";
import { RotateCw } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { Period } from "@/lib/admin-dashboard";
import { PAYMENT_STATUS_FILTERS, periodParams } from "@/lib/admin-payments";
import {
  hasReportFilters,
  NO_REPORT_FILTERS,
  readReportFilters,
  reportHref,
  WORKER_SORTS,
  type FilterOption,
  type ReportFilterOptions,
  type ReportFilters as Filters,
} from "@/lib/admin-reports";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.reports.filters;

/** A choice in the address that is no longer offered still shows what is filtered. */
function withCurrent(options: readonly FilterOption[], value: string | null): FilterOption[] {
  return value && !options.some((o) => o.value === value) ? [...options, { value, label: value }] : [...options];
}

/**
 * The filters of a report. A GET form, so it also works before JavaScript
 * loads; with it, a choice applies at once.
 */
export function ReportFilters({
  path,
  period,
  filters,
  options,
}: {
  path: string;
  period: Period;
  filters: Filters;
  options: ReportFilterOptions;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const { report, category, location, provider, status, sort } = filters;

  // The fields keep their own values, so a link such as Clear Filters has to set them.
  useEffect(() => {
    for (const [name, value] of Object.entries({ category, location, provider, status, sort })) {
      const field = formRef.current?.elements.namedItem(name);
      if (field instanceof HTMLSelectElement) field.value = value ?? "";
    }
  }, [category, location, provider, status, sort]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    startTransition(() => router.push(reportHref(path, period, readReportFilters(data)), { scroll: false }));
  }
  const apply = () => formRef.current?.requestSubmit();
  const extra = report === "payments" || report === "workers";

  return (
    <form ref={formRef} method="get" action={path} role="search" aria-label={t.label} aria-busy={pending || undefined} onSubmit={submit} className="@container">
      {Object.entries({ ...periodParams(period), ...(report !== "overview" && { report }) }).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className={cn("grid grid-cols-1 gap-3 @md:grid-cols-2 @3xl:items-end", extra ? "@3xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]" : "@3xl:grid-cols-[repeat(3,minmax(0,1fr))_auto]")}>
        <Select id="report-category" name="category" label={t.category} placeholder={t.allCategories} defaultValue={category ?? ""} options={withCurrent(options.categories, category)} onChange={apply} className="text-small" />
        <Select id="report-location" name="location" label={t.location} placeholder={t.allLocations} defaultValue={location ?? ""} options={withCurrent(options.locations, location)} onChange={apply} className="text-small" />
        <Select id="report-provider" name="provider" label={t.provider} placeholder={t.allProviders} defaultValue={provider ?? ""} options={withCurrent(options.providers, provider)} onChange={apply} className="text-small" />
        {report === "payments" && (
          <Select
            id="report-status"
            name="status"
            label={t.status}
            placeholder={t.allStatuses}
            defaultValue={status ?? ""}
            options={PAYMENT_STATUS_FILTERS.map((s) => ({ value: s, label: ADMIN_TEXT.paymentStatuses[s] ?? s }))}
            onChange={apply}
            className="text-small"
          />
        )}
        {report === "workers" && (
          <Select
            id="report-sort"
            name="sort"
            label={t.sort}
            defaultValue={sort}
            options={WORKER_SORTS.map((s) => ({ value: s, label: ADMIN_TEXT.reports.sorts[s] }))}
            onChange={apply}
            className="text-small"
          />
        )}
        <div className="flex h-13 flex-wrap items-center justify-end gap-2 @md:max-@3xl:col-start-2">
          {hasReportFilters(filters) && (
            <Link href={reportHref(path, period, filters, NO_REPORT_FILTERS)} scroll={false} className={buttonClasses({ variant: "ghost", size: "md" })}>
              <RotateCw aria-hidden="true" />
              {t.clear}
            </Link>
          )}
          <Button type="submit" variant="navy" size="md">
            {t.apply}
          </Button>
        </div>
      </div>
      {report === "payments" && <p className="mt-2 text-caption text-muted">{t.statusHint}</p>}
    </form>
  );
}
