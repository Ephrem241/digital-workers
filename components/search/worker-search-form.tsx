import Form from "next/form";
import { MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { HOME_TEXT, LOCATIONS, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Profession + location search. A GET form to /browse, so it works without
 * JavaScript and the filters end up in the URL (?q=...&location=...).
 *
 * One pill-shaped row at every width, as in the approved design: profession,
 * location, then Search. On phones the fields use their compact padding.
 */
export function WorkerSearchForm({ className }: { className?: string }) {
  const t = HOME_TEXT.search;
  return (
    <Form
      action={ROUTES.browse}
      role="search"
      aria-label={t.formLabel}
      className={cn(
        "flex items-center rounded-full border border-border/70 bg-surface p-1.5 shadow-lg sm:p-2",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <Input
          id="hero-search-q"
          name="q"
          type="search"
          label={t.professionLabel}
          hideLabel
          placeholder={t.professionPlaceholder}
          autoComplete="off"
          icon={<Search />}
          compact
          className="text-ellipsis border-transparent shadow-none max-sm:rounded-full sm:rounded-full sm:placeholder:text-small"
        />
      </div>
      <span aria-hidden="true" className="h-7 w-px shrink-0 bg-border sm:h-8" />
      <div className="w-[6.35rem] shrink-0 min-[400px]:w-36 sm:w-44 lg:w-40">
        <Select
          id="hero-search-location"
          name="location"
          label={t.locationLabel}
          hideLabel
          placeholder={t.locationPlaceholder}
          options={LOCATIONS}
          icon={<MapPin />}
          compact
          className="border-transparent shadow-none max-sm:rounded-full sm:rounded-full"
        />
      </div>
      <Button type="submit" size="lg" className="shrink-0 rounded-full max-sm:h-11 max-sm:px-3.5 max-sm:text-small">
        {t.submit}
      </Button>
    </Form>
  );
}
