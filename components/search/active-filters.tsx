import { X } from "lucide-react";
import { ChipLink } from "@/components/ui/chip";
import { BROWSE_TEXT, LOCATIONS, PROFILE_TEXT } from "@/lib/constants";
import { browseHref, type WorkerSearchParams } from "@/lib/worker-search";
import type { Category } from "@/types";

/** Removable chips for each active filter. Each chip is a link to the URL without it. */
export function ActiveFilters({
  params,
  categories,
}: {
  params: WorkerSearchParams;
  categories: readonly Category[];
}) {
  const t = BROWSE_TEXT.results;
  const chips: { key: string; label: string; href: string }[] = [];

  if (params.q) chips.push({ key: "q", label: t.searchChip(params.q), href: browseHref(params, { q: "" }) });
  for (const slug of params.categories) {
    const name = categories.find((c) => c.slug === slug)?.name ?? slug;
    chips.push({
      key: `category-${slug}`,
      label: name,
      href: browseHref(params, { categories: params.categories.filter((c) => c !== slug) }),
    });
  }
  if (params.location) {
    const name = LOCATIONS.find((l) => l.value === params.location)?.label ?? params.location;
    chips.push({ key: "location", label: name, href: browseHref(params, { location: null }) });
  }
  if (params.minExperience > 0) {
    chips.push({
      key: "exp",
      label: t.experienceChip(params.minExperience),
      href: browseHref(params, { minExperience: 0 }),
    });
  }
  if (params.availability) {
    chips.push({
      key: "availability",
      label: PROFILE_TEXT.availability[params.availability],
      href: browseHref(params, { availability: null }),
    });
  }
  if (params.verifiedOnly) {
    chips.push({ key: "verified", label: t.verifiedChip, href: browseHref(params, { verifiedOnly: false }) });
  }

  if (chips.length === 0) return null;

  return (
    <ul aria-label={t.activeFiltersLabel} className="flex flex-wrap gap-x-2 gap-y-3">
      {chips.map((chip) => (
        <li key={chip.key}>
          <ChipLink
            href={chip.href}
            variant="outline"
            aria-label={t.removeFilter(chip.label)}
            trailingIcon={<X />}
          >
            {chip.label}
          </ChipLink>
        </li>
      ))}
    </ul>
  );
}
