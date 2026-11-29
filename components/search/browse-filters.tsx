import Form from "next/form";
import Link from "next/link";
import { MapPin, Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { BROWSE_TEXT, LOCATIONS, ROUTES } from "@/lib/constants";
import { hasActiveFilters, type WorkerSearchParams } from "@/lib/worker-search";
import type { Category } from "@/types";

export type BrowseFiltersProps = {
  params: WorkerSearchParams;
  categories: readonly Category[];
};

/**
 * Filter form for /browse. A plain GET form: it works without JavaScript and
 * keeps every filter in the URL, so results can be shared and bookmarked.
 */
export function BrowseFilters({ params, categories }: BrowseFiltersProps) {
  const t = BROWSE_TEXT.filters;
  return (
    <Card padding="md" className="lg:sticky lg:top-24">
      <Form action={ROUTES.browse} role="search" aria-label={t.formLabel} className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-h4">
            <SlidersHorizontal aria-hidden="true" className="size-5 text-green" />
            {t.title}
          </h2>
          {hasActiveFilters(params) && (
            <Link
              href={ROUTES.browse}
              className="inline-flex min-h-11 items-center rounded-sm px-1 text-small font-semibold text-green-700 underline-offset-4 hover:underline"
            >
              {t.clear}
            </Link>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <div className="sm:col-span-2 lg:col-span-1">
            <Input
              id="browse-q"
              name="q"
              type="search"
              label={t.searchLabel}
              placeholder={t.searchPlaceholder}
              defaultValue={params.q}
              maxLength={100}
              autoComplete="off"
              icon={<Search />}
            />
          </div>
          <Select
            id="browse-category"
            name="category"
            label={t.categoryLabel}
            placeholder={t.categoryPlaceholder}
            options={categories.map((c) => ({ value: c.slug, label: c.name }))}
            defaultValue={params.category ?? ""}
          />
          <Select
            id="browse-location"
            name="location"
            label={t.locationLabel}
            placeholder={t.locationPlaceholder}
            options={LOCATIONS}
            defaultValue={params.location ?? ""}
            icon={<MapPin />}
          />
          <Select
            id="browse-sort"
            name="sort"
            label={t.sortLabel}
            options={BROWSE_TEXT.sorts}
            defaultValue={params.sort}
          />
          <label
            htmlFor="browse-verified"
            className="flex min-h-11 cursor-pointer items-center gap-3 self-end text-small font-medium text-text"
          >
            <input
              id="browse-verified"
              name="verified"
              type="checkbox"
              value="1"
              defaultChecked={params.verifiedOnly}
              className="size-5 shrink-0 cursor-pointer rounded-sm accent-green"
            />
            {t.verifiedLabel}
          </label>
        </div>

        <Button type="submit" size="lg" fullWidth>
          {t.apply}
        </Button>
      </Form>
    </Card>
  );
}
