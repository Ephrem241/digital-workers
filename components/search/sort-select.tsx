"use client";

import Form from "next/form";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { BROWSE_TEXT, ROUTES } from "@/lib/constants";
import { DEFAULT_SEARCH, type WorkerSearchParams } from "@/lib/worker-search";

/**
 * "Sort by" in the results header. A GET form that keeps every filter as a
 * hidden field and submits itself when the sort changes (back to page 1).
 * Without JavaScript an Apply button appears instead.
 */
export function SortSelect({ params }: { params: WorkerSearchParams }) {
  const t = BROWSE_TEXT.sort;
  return (
    <Form action={ROUTES.browse} className="flex items-center gap-2">
      {params.q && <input type="hidden" name="q" value={params.q} />}
      {params.categories.map((c) => (
        <input key={c} type="hidden" name="category" value={c} />
      ))}
      {params.location && <input type="hidden" name="location" value={params.location} />}
      {params.verifiedOnly && <input type="hidden" name="verified" value="1" />}
      {params.minExperience > 0 && <input type="hidden" name="exp" value={String(params.minExperience)} />}
      {params.availability && <input type="hidden" name="availability" value={params.availability} />}
      {params.view !== DEFAULT_SEARCH.view && <input type="hidden" name="view" value={params.view} />}

      <span aria-hidden="true" className="text-small font-medium whitespace-nowrap text-text">
        {t.label}
      </span>
      <div className="w-52">
        <Select
          id="browse-sort"
          name="sort"
          label={t.label}
          hideLabel
          options={t.options}
          defaultValue={params.sort}
          icon={<Star className="fill-accent text-accent" />}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          className="h-11 pl-11 text-small"
        />
      </div>
      <noscript>
        <Button type="submit" size="sm" variant="outline">
          {t.apply}
        </Button>
      </noscript>
    </Form>
  );
}
