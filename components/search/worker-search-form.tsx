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
 */
export function WorkerSearchForm({ className }: { className?: string }) {
  const t = HOME_TEXT.search;
  return (
    <Form
      action={ROUTES.browse}
      role="search"
      aria-label={t.formLabel}
      className={cn(
        "flex flex-col gap-2 rounded-card border border-border bg-surface p-2 shadow-md sm:flex-row sm:items-center sm:gap-0 sm:rounded-full sm:pl-2",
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
          className="border-transparent shadow-none sm:rounded-full"
        />
      </div>
      <span aria-hidden="true" className="hidden h-8 w-px bg-border sm:block" />
      <div className="sm:w-52">
        <Select
          id="hero-search-location"
          name="location"
          label={t.locationLabel}
          hideLabel
          placeholder={t.locationPlaceholder}
          options={LOCATIONS}
          icon={<MapPin />}
          className="border-transparent shadow-none sm:rounded-full"
        />
      </div>
      <Button type="submit" size="lg" className="sm:rounded-full sm:px-8">
        {t.submit}
      </Button>
    </Form>
  );
}
