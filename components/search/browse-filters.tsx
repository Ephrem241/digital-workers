import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  Funnel,
  MapPin,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { BROWSE_TEXT, LOCATIONS, PROFILE_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  activeFilterCount,
  AVAILABILITIES,
  browseHref,
  DEFAULT_SEARCH,
  EXPERIENCE_MINIMUMS,
  type WorkerSearchParams,
} from "@/lib/worker-search";
import type { Category } from "@/types";

export type BrowseFiltersProps = {
  params: WorkerSearchParams;
  categories: readonly Category[];
  /** Workers per category for the other active filters, or null when unknown. */
  counts: Readonly<Record<string, number>> | null;
};

const t = BROWSE_TEXT.filters;

const EXPERIENCE_OPTIONS = EXPERIENCE_MINIMUMS.filter((n) => n > 0).map((n) => ({
  value: String(n),
  label: t.experienceOption(n),
}));
const AVAILABILITY_OPTIONS = AVAILABILITIES.map((a) => ({ value: a, label: PROFILE_TEXT.availability[a] }));

/**
 * Filter panel for /browse. Plain GET forms: they work without JavaScript and
 * keep every filter in the URL, so results can be shared and bookmarked.
 *
 * From lg up the panel is an always-open sidebar; below lg it is a closed
 * disclosure above the results, so results come first on phones. The panel
 * is rendered once per layout (only one is ever displayed), with its own id
 * prefix so labels stay unique.
 */
export function BrowseFilters(props: BrowseFiltersProps) {
  const active = activeFilterCount(props.params);
  return (
    <>
      <details className="group/filters overflow-hidden rounded-card border border-border bg-surface shadow-sm lg:hidden">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 bg-navy px-5 py-3 text-white [&::-webkit-details-marker]:hidden">
          <Funnel aria-hidden="true" className="size-5 shrink-0" />
          <span className="text-h4 font-bold">{t.title}</span>
          {active > 0 && (
            <span className="rounded-full bg-surface px-2.5 py-0.5 text-caption font-bold text-navy">
              {t.activeCount(active)}
            </span>
          )}
          <ChevronDown
            aria-hidden="true"
            className="ml-auto size-5 shrink-0 transition-transform duration-150 group-open/filters:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <FilterForm {...props} idPrefix="m" />
      </details>

      <aside
        aria-labelledby="browse-filters-title"
        className="hidden overflow-hidden rounded-card border border-border bg-surface shadow-card lg:block"
      >
        <div className="flex items-center justify-between gap-2 bg-navy px-4 py-4">
          <h2 id="browse-filters-title" className="flex items-center gap-2 text-h4 font-bold whitespace-nowrap text-white">
            <Funnel aria-hidden="true" className="size-5" />
            {t.title}
          </h2>
          {active > 0 && <ClearLink params={props.params} />}
        </div>
        <FilterForm {...props} idPrefix="d" />
      </aside>
    </>
  );
}

/** Back to all workers, keeping the sort and layout the visitor chose. */
function ClearLink({ params, onLight = false }: { params: WorkerSearchParams; onLight?: boolean }) {
  return (
    <Link
      href={browseHref({ ...DEFAULT_SEARCH, sort: params.sort, view: params.view })}
      className={cn(
        "relative shrink-0 rounded-sm text-small font-semibold whitespace-nowrap underline-offset-4 before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-1/2 before:content-[''] hover:underline",
        onLight ? "text-green-700" : "text-white",
      )}
    >
      {t.clear}
    </Link>
  );
}

function SectionHeading({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-body font-bold text-navy [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-green">
      {icon}
      {children}
    </span>
  );
}

function FilterForm({ params, categories, counts, idPrefix }: BrowseFiltersProps & { idPrefix: string }) {
  const id = (name: string) => `browse-${idPrefix}-${name}`;
  const checkbox =
    "size-5 shrink-0 cursor-pointer rounded-sm border-border accent-green";

  return (
    <Form action={ROUTES.browse} role="search" aria-label={t.formLabel} className="flex flex-col gap-6 p-5">
      {/* Keep the sort and layout chosen in the results header. */}
      {params.sort !== DEFAULT_SEARCH.sort && <input type="hidden" name="sort" value={params.sort} />}
      {params.view !== DEFAULT_SEARCH.view && <input type="hidden" name="view" value={params.view} />}

      <Input
        id={id("q")}
        name="q"
        type="search"
        label={t.searchLabel}
        hideLabel
        placeholder={t.searchPlaceholder}
        defaultValue={params.q}
        maxLength={100}
        autoComplete="off"
        icon={<Search />}
        className="h-11 shadow-none"
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2">
          <SectionHeading icon={<BriefcaseBusiness />}>{t.categoryLegend}</SectionHeading>
        </legend>
        {categories.map((c) => {
          const count = counts?.[c.slug];
          return (
            <label
              key={c.slug}
              htmlFor={id(`cat-${c.slug}`)}
              className="flex min-h-8 cursor-pointer items-center gap-3 text-small text-text pointer-coarse:min-h-11"
            >
              <input
                id={id(`cat-${c.slug}`)}
                name="category"
                type="checkbox"
                value={c.slug}
                defaultChecked={params.categories.includes(c.slug)}
                className={checkbox}
              />
              <span className="min-w-0 flex-1">{c.name}</span>
              {count !== undefined && (
                <>
                  <span aria-hidden="true" className="text-muted">
                    {t.categoryCount(count)}
                  </span>
                  <span className="sr-only">, {t.categoryCountLabel(count)}</span>
                </>
              )}
            </label>
          );
        })}
      </fieldset>

      <div className="flex flex-col gap-2">
        <SectionHeading icon={<MapPin />}>{t.locationLabel}</SectionHeading>
        <Select
          id={id("location")}
          name="location"
          label={t.locationLabel}
          hideLabel
          placeholder={t.locationPlaceholder}
          options={LOCATIONS}
          defaultValue={params.location ?? ""}
          className="h-11 text-small shadow-none"
        />
      </div>

      <div className="flex flex-col gap-2">
        <SectionHeading icon={<Star />}>{t.experienceLabel}</SectionHeading>
        <Select
          id={id("exp")}
          name="exp"
          label={t.experienceLabel}
          hideLabel
          placeholder={t.experiencePlaceholder}
          options={EXPERIENCE_OPTIONS}
          defaultValue={params.minExperience > 0 ? String(params.minExperience) : ""}
          className="h-11 text-small shadow-none"
        />
      </div>

      <div className="flex flex-col gap-2">
        <SectionHeading icon={<CalendarDays />}>{t.availabilityLabel}</SectionHeading>
        <Select
          id={id("availability")}
          name="availability"
          label={t.availabilityLabel}
          hideLabel
          placeholder={t.availabilityPlaceholder}
          options={AVAILABILITY_OPTIONS}
          defaultValue={params.availability ?? ""}
          className="h-11 text-small shadow-none"
        />
      </div>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2">
          <SectionHeading icon={<ShieldCheck />}>{t.verificationLegend}</SectionHeading>
        </legend>
        <label
          htmlFor={id("verified")}
          className="flex min-h-8 cursor-pointer items-center gap-3 text-small text-text pointer-coarse:min-h-11"
        >
          <input
            id={id("verified")}
            name="verified"
            type="checkbox"
            value="1"
            defaultChecked={params.verifiedOnly}
            className={checkbox}
          />
          {t.verifiedLabel}
        </label>
      </fieldset>

      <div className="flex flex-col items-center gap-2">
        <Button type="submit" size="md" fullWidth>
          <Search aria-hidden="true" />
          {t.apply}
        </Button>
        {/* Phones: the navy header is the disclosure, so Clear All lives here. */}
        {idPrefix === "m" && activeFilterCount(params) > 0 && <ClearLink params={params} onLight />}
      </div>
    </Form>
  );
}
