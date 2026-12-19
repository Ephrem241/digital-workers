"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent } from "react";
import { LayoutGrid, List, MapPin, RotateCw, Search, Tags } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { AdminCategory } from "@/lib/admin";
import {
  ADMIN_WORKER_SORTS,
  readWorkerFilters,
  WORKER_TABS,
  workersHref,
  type AdminWorkerFilters,
  type WorkerCounts,
  type WorkerLocation,
} from "@/lib/admin-workers";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.workers;
const FORM_ID = "worker-filters";

/**
 * Tabs, sort, layout and filters. Everything lives in the URL. The filters are
 * one GET form, so they also work before JavaScript loads; with it, a select
 * applies at once and empty values stay out of the address.
 */
export function WorkerToolbar({
  path,
  filters,
  counts,
  categories,
  locations,
}: {
  path: string;
  filters: AdminWorkerFilters;
  counts: WorkerCounts;
  categories: readonly AdminCategory[];
  locations: readonly WorkerLocation[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const { search, categorySlug, locationSlug, sort } = filters;

  // The fields keep their own values, so a link such as Clear Filters has to set them.
  useEffect(() => {
    const fields = formRef.current?.elements;
    const set = (name: string, value: string) => {
      const field = fields?.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value;
    };
    set("q", search);
    set("category", categorySlug ?? "");
    set("location", locationSlug ?? "");
    set("sort", sort);
  }, [search, categorySlug, locationSlug, sort]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    startTransition(() => router.push(workersHref(path, readWorkerFilters(data)), { scroll: false }));
  }
  const apply = () => formRef.current?.requestSubmit();

  const tabCount = {
    all: counts.total,
    verified: counts.verified,
    pending: counts.pending,
    suspended: counts.suspended,
    rejected: counts.rejected,
    draft: counts.drafts,
  };
  const views = [
    { view: "grid" as const, icon: <LayoutGrid /> },
    { view: "list" as const, icon: <List /> },
  ];

  return (
    <div aria-busy={pending || undefined} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
        {/* The row scrolls inside itself on phones; the padding keeps focus rings visible. */}
        <nav aria-label={t.tabsLabel} className="-mx-4 overflow-x-auto px-4 py-1 md:-mx-1 md:px-1">
          <ul className="flex w-max gap-2">
            {WORKER_TABS.map((status) => {
              const current = filters.status === status;
              const key = status ?? "all";
              return (
                <li key={key}>
                  <Link
                    href={workersHref(path, filters, { status })}
                    scroll={false}
                    aria-current={current ? "true" : undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-full px-4 text-small font-semibold whitespace-nowrap transition-colors",
                      current
                        ? "bg-green text-white shadow-glow-green"
                        : "border border-border bg-surface text-navy hover:border-green hover:text-green-700",
                    )}
                  >
                    {t.tab(t.tabs[key], tabCount[key])}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex shrink-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span aria-hidden="true" className="text-small font-medium whitespace-nowrap text-text max-sm:hidden">
              {t.sortLabel}
            </span>
            <div className="w-48 min-w-0 sm:w-52">
              <Select
                id="worker-sort"
                form={FORM_ID}
                name="sort"
                label={t.sortLabel}
                hideLabel
                defaultValue={sort}
                options={ADMIN_WORKER_SORTS.map((s) => ({ value: s, label: t.sorts[s] }))}
                onChange={apply}
                className="text-small"
              />
            </div>
          </div>
          <div
            role="group"
            aria-label={t.viewLabel}
            className="flex rounded-control border border-border bg-surface p-0.5 shadow-sm"
          >
            {views.map(({ view, icon }) => {
              const current = filters.view === view;
              return (
                <Link
                  key={view}
                  href={workersHref(path, filters, { view })}
                  scroll={false}
                  aria-label={t.views[view]}
                  aria-current={current ? "true" : undefined}
                  className={cn(
                    "inline-flex size-11 items-center justify-center rounded-lg transition-colors [&_svg]:size-5",
                    current ? "bg-green text-white shadow-glow-green" : "text-navy hover:bg-surface-muted",
                  )}
                >
                  <span aria-hidden="true" className="contents">
                    {icon}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      <form
        ref={formRef}
        id={FORM_ID}
        method="get"
        action={path}
        role="search"
        aria-label={t.filtersLabel}
        onSubmit={submit}
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_13rem_12.5rem_auto] xl:items-center"
      >
        {filters.status && <input type="hidden" name="status" value={filters.status} />}
        {filters.view !== "list" && <input type="hidden" name="view" value={filters.view} />}
        <div className="relative sm:col-span-2 xl:col-span-1">
          <Input
            id="worker-search"
            name="q"
            type="search"
            label={t.search}
            hideLabel
            placeholder={t.searchPlaceholder}
            defaultValue={search}
            maxLength={80}
            icon={<Search />}
            className="pr-26"
          />
          <div className="absolute inset-y-0 right-1.5 flex items-center">
            <button type="submit" className={buttonClasses({ variant: "navy", size: "sm" })}>
              {t.searchButton}
            </button>
          </div>
        </div>
        <Select
          id="worker-category"
          name="category"
          label={t.category}
          hideLabel
          placeholder={t.allCategories}
          defaultValue={categorySlug ?? ""}
          options={categories.map((c) => ({ value: c.slug, label: c.name }))}
          icon={<Tags />}
          onChange={apply}
          className="text-small"
        />
        <Select
          id="worker-location"
          name="location"
          label={t.location}
          hideLabel
          placeholder={t.allLocations}
          defaultValue={locationSlug ?? ""}
          options={locations.map((l) => ({ value: l.slug, label: l.name }))}
          icon={<MapPin />}
          onChange={apply}
          className="text-small"
        />
        <Link
          href={workersHref(path, readWorkerFilters({}), { view: filters.view })}
          scroll={false}
          className={buttonClasses({ variant: "outline", className: "sm:col-span-2 xl:col-span-1" })}
        >
          <RotateCw aria-hidden="true" />
          {t.clear}
        </Link>
      </form>
    </div>
  );
}
