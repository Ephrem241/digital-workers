import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Heart,
  House,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { CategoryCard } from "@/components/categories/category-card";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { PaymentResultView } from "@/components/checkout/payment-result-view";
import { FormAlert } from "@/components/forms/form-alert";
import { BrandBanner } from "@/components/layout/brand-banner";
import { BrandPanel } from "@/components/layout/brand-panel";
import { Logo } from "@/components/layout/logo";
import { GuestActions, NavLinks } from "@/components/navigation/site-header";
import { SearchBar } from "@/components/search/search-bar";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ChipButton } from "@/components/ui/chip";
import { DismissibleAlert } from "@/components/ui/dismissible-alert";
import { FeatureCard } from "@/components/ui/feature-card";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { SectionHeading } from "@/components/ui/section-heading";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { StoreBadge } from "@/components/ui/store-badge";
import { Switch } from "@/components/ui/switch";
import { VerificationBadge } from "@/components/workers/verification-badge";
import { AdminPieces } from "@/components/admin/workers/admin-pieces-demo";
import { WorkerCard } from "@/components/workers/worker-card";
import { ProfileHighlights } from "@/components/workers/worker-profile";
import { DEMO_CHECKOUT as C, DEMO_SHOWCASE as D } from "@/lib/demo-data";
import { LOCATIONS, ROUTES, UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

/*
 * Development-only reference board (spec 0001). The top part reproduces
 * design/pc/Digital Workers Design System Showcase.png so the two can be
 * compared side by side; the "States" part below shows every other state.
 * Hover and focus looks are forced with `forceState`, which only this page uses.
 */

const swatches = [
  { name: "Navy", hex: "#0B2345", className: "bg-navy" },
  { name: "Emerald", hex: "#07864B", className: "bg-green" },
  { name: "Light Green", hex: "#E6F7F1", className: "bg-green-50" },
  { name: "Warm White", hex: "#FAFBFC", className: "bg-background ring-1 ring-border" },
  { name: "Accent", hex: "#F59E0B", className: "bg-accent" },
  { name: "Success", hex: "#22C55E", className: "bg-success-bright" },
  { name: "Error", hex: "#EF4444", className: "bg-error-bright" },
] as const;

const typeRows = [
  { style: "H1", weight: "Bold", size: "40px" },
  { style: "H2", weight: "Semibold", size: "32px" },
  { style: "H3", weight: "Semibold", size: "24px" },
  { style: "Body", weight: "Regular", size: "16px" },
  { style: "Small", weight: "Regular", size: "14px" },
] as const;

const icons = [
  { Icon: Search, name: "Search" },
  { Icon: House, name: "Home" },
  { Icon: UserRound, name: "Profile", green: true },
  { Icon: Heart, name: "Favorites" },
  { Icon: Phone, name: "Phone" },
  { Icon: CalendarDays, name: "Calendar" },
  { Icon: Settings, name: "Settings" },
  { Icon: Bell, name: "Notifications" },
] as const;

const glows = [
  ["shadow-card", "card"],
  ["shadow-card-hover", "card-hover"],
  ["shadow-glow-green", "glow-green"],
  ["shadow-glow-navy", "glow-navy"],
  ["shadow-glow-success", "glow-success"],
  ["shadow-glow-info", "glow-info"],
  ["shadow-glow-warning", "glow-warning"],
  ["shadow-glow-error", "glow-error"],
  ["shadow-focus", "focus"],
] as const;

const radii = [
  ["rounded-control", "control · 12px"],
  ["rounded-swatch", "swatch · 14px"],
  ["rounded-card", "card · 16px"],
  ["rounded-panel", "panel · 24px"],
  ["rounded-full", "pill"],
] as const;

const typeScale = [
  ["text-specimen", "Specimen · 96 / 64px · 800"],
  ["text-display", "Display · 56 / 36px · 800"],
  ["text-h1", "H1 · 40 / 30px · 700"],
  ["text-h2", "H2 · 32 / 26px · 600"],
  ["text-h3", "H3 · 24 / 20px · 600"],
  ["text-h4", "H4 · 20 / 18px · 600"],
  ["text-body", "Body · 16px · 400"],
  ["text-small", "Small · 14px · 400"],
  ["text-caption", "Caption · 12px · 500"],
] as const;

const noop = "#";
const pageHref = (p: number) => `/design-system?page=${p}#pagination`;

/** A titled block on the board, with the green bar heading from the image. */
function Block({ id, title, children, className }: { id: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-5", className)}>
      <SectionHeading id={id} title={title} as="h2" size="md" bar className="[&_h2]:text-h4 [&_h2]:font-bold" />
      {children}
    </section>
  );
}

/** A small label above a sample. */
function Label({ children, as: Tag = "h3" }: { children: ReactNode; as?: "h3" | "h4" }) {
  return <Tag className="text-body font-bold text-navy">{children}</Tag>;
}

/** A labelled cell in the States section. */
function State({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <figure className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div className="flex min-h-12 flex-wrap items-center gap-3">{children}</div>
      <figcaption className="text-caption text-muted">{label}</figcaption>
    </figure>
  );
}

export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main id="main" className="bg-background px-4 py-6 md:px-6 lg:px-6 lg:py-8">
      <h1 className="sr-only">Digital Workers design system</h1>

      {/* ───────────────── Board: matches the showcase image ───────────────── */}
      <div className="mx-auto grid max-w-board gap-8 md:grid-cols-2 xl:grid-cols-[296px_minmax(0,1fr)] xl:gap-x-8 xl:gap-y-10">
        <BrandPanel sideways className="md:col-span-2 xl:col-span-1 xl:row-span-2" />

        {/* Row 1: colours, typography, buttons */}
        <div className="grid gap-8 md:col-span-2 md:grid-cols-2 xl:col-span-1 xl:grid-cols-[minmax(0,4.7fr)_minmax(0,3.5fr)_minmax(0,3.5fr)] xl:gap-0 xl:divide-x xl:divide-border">
          <Block id="ds-colors" title="Brand Colors" className="md:col-span-2 xl:col-span-1 xl:pr-6">
            <ul className="grid grid-cols-4 gap-x-3 gap-y-5 sm:grid-cols-7">
              {swatches.map((s) => (
                <li key={s.name} className="flex flex-col items-center gap-2 text-center">
                  <span className={cn("aspect-[1/1.2] w-full max-w-16 rounded-swatch shadow-card", s.className)} />
                  <span className="flex flex-col">
                    <span className="text-caption font-semibold text-navy">{s.name}</span>
                    <span className="text-caption text-muted">{s.hex}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Block>

          <Block id="ds-type" title="Typography" className="xl:px-6">
            <div className="flex items-center gap-5">
              <div className="flex shrink-0 flex-col items-center">
                <span aria-hidden="true" className="text-specimen text-navy">
                  Aa
                </span>
                <span className="text-h3 font-semibold text-navy">Manrope</span>
              </div>
              <table className="w-full text-small">
                <caption className="sr-only">Type scale</caption>
                <thead className="sr-only">
                  <tr>
                    <th scope="col">Style</th>
                    <th scope="col">Weight</th>
                    <th scope="col">Desktop size</th>
                  </tr>
                </thead>
                <tbody>
                  {typeRows.map((r) => (
                    <tr key={r.style}>
                      <th scope="row" className="py-1 pr-3 text-left font-semibold text-navy">
                        {r.style}
                      </th>
                      <td className="py-1 pr-3 text-muted">{r.weight}</td>
                      <td className="py-1 text-right text-muted tabular-nums">{r.size}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Block>

          <Block id="ds-buttons" title="Buttons" className="xl:pl-6">
            <div className="grid grid-cols-2 gap-2.5 [&>button]:px-3 [&>button]:text-small">
              <Button variant="navy" trailingIcon={<ArrowRight aria-hidden="true" />}>
                {D.buttons.getStarted}
              </Button>
              <Button leadingIcon={<Search aria-hidden="true" />}>{D.buttons.search}</Button>
              <Button leadingIcon={<Lock aria-hidden="true" />}>
                {D.buttons.unlock}
              </Button>
              <Button variant="outline">{D.buttons.learnMore}</Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <IconButton tone="navy" label={D.iconButtons.next}>
                <ArrowRight />
              </IconButton>
              <IconButton tone="surface" label={D.iconButtons.save}>
                <Heart />
              </IconButton>
              <IconButton tone="surface" label={D.iconButtons.share}>
                <Share2 />
              </IconButton>
              <IconButton tone="primary" label={D.iconButtons.add}>
                <Plus />
              </IconButton>
            </div>
          </Block>
        </div>

        {/* Row 2: UI components, worker card, feature + stats, alerts */}
        <div className="grid gap-8 md:col-span-2 md:grid-cols-2 xl:col-span-1 xl:grid-cols-[minmax(0,1.02fr)_minmax(0,1.1fr)_minmax(0,0.95fr)_minmax(0,1.15fr)] xl:items-start xl:border-t xl:border-border xl:pt-6">
          <Block id="ds-ui" title="UI Components">
            <div className="flex flex-col gap-2.5">
              <Label>Search Bar</Label>
              <SearchBar id="ds-search" />
            </div>
            <div className="flex flex-col gap-2.5">
              <Label>Select Dropdown</Label>
              <Select
                id="ds-location"
                label="Location"
                hideLabel
                icon={<MapPin />}
                options={LOCATIONS}
                defaultValue={D.location}
              />
            </div>
            <div className="flex flex-col gap-2.5">
              <Label>Input Field</Label>
              <Input id="ds-email" label="Email" hideLabel type="email" icon={<Mail />} placeholder={D.emailPlaceholder} />
            </div>
            <div className="flex flex-col gap-1">
              <Label>Toggle / Switch</Label>
              <Switch id="ds-verified" label={D.verifiedOnly} defaultChecked />
            </div>
            <CategoryCard appearance="tint" slug={D.category.slug} name={D.category.name} href={noop} />
          </Block>

          <Block id="ds-worker" title="Worker Card">
            <WorkerCard
              worker={D.worker}
              size="lg"
              action={
                <IconButton tone="plain" size="sm" label={`${D.iconButtons.save}: ${D.worker.displayName}`}>
                  <Heart />
                </IconButton>
              }
            />
          </Block>

          <div className="flex flex-col gap-8">
            <Block id="ds-feature" title="Feature Card">
              <FeatureCard
                as="h3"
                icon={<ShieldCheck />}
                title={D.feature.title}
                description={D.feature.description}
                link={{ href: noop, label: D.feature.linkLabel }}
              />
            </Block>
            <Block id="ds-stats" title="Stats Card">
              <StatCard icon={<Users />} value={D.stat.value} label={D.stat.label} />
            </Block>
          </div>

          <Block id="ds-alerts" title="Alerts & Notifications">
            <div className="flex flex-col gap-4">
              {D.alerts.map((a) => (
                <DismissibleAlert key={a.title} tone={a.tone} title={a.title}>
                  {a.body}
                </DismissibleAlert>
              ))}
            </div>
          </Block>
        </div>

        {/* Row 3: navigation, pagination + chips, icons */}
        <div className="grid gap-8 md:col-span-2 xl:grid-cols-[minmax(0,7.2fr)_minmax(0,3.25fr)_minmax(0,3.25fr)] xl:gap-0 xl:divide-x xl:divide-border">
          <Block id="ds-nav" title="Navigation" className="xl:pr-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-surface px-4 py-3 shadow-card xl:flex-nowrap">
              <Logo href={ROUTES.home} />
              <NavLinks currentHref={ROUTES.home} dense className="max-lg:w-full max-lg:overflow-x-auto" />
              <div className="lg:ml-auto">
                <GuestActions size="sm" />
              </div>
            </div>
          </Block>

          <Block id="pagination" title="Pagination" className="xl:px-6">
            <Pagination currentPage={1} totalPages={5} hrefForPage={pageHref} />
            <ul aria-label="Category chips" className="flex flex-wrap gap-x-1.5 gap-y-3">
              {D.chips.map((c) => (
                <li key={c}>
                  <ChipButton>{c}</ChipButton>
                </li>
              ))}
              <li>
                <ChipButton variant="outline" leadingIcon={<Plus />}>
                  {UI_TEXT.more}
                </ChipButton>
              </li>
            </ul>
          </Block>

          <Block id="ds-icons" title="Icons (Sample)" className="xl:pl-6">
            <ul className="flex flex-wrap items-center gap-x-3 gap-y-4">
              {icons.map(({ Icon, name, ...rest }) => (
                <li key={name} className={"green" in rest ? "text-green" : "text-navy"}>
                  <Icon aria-hidden="true" className="size-icon-xl" />
                  <span className="sr-only">{name}</span>
                </li>
              ))}
            </ul>
          </Block>
        </div>

        <BrandBanner className="md:col-span-2" />
      </div>

      {/* ───────────────── States: everything the image cannot show ───────────────── */}
      <div className="mx-auto mt-16 flex max-w-board flex-col gap-12 border-t border-border pt-12">
        <SectionHeading
          title="States"
          bar
          description="Hover and focus are forced for display. Tab through the page to see real focus rings."
        />

        <Block id="st-buttons" title="Buttons">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(["primary", "navy", "secondary", "outline", "ghost", "danger"] as const).map((v) => (
              <State key={v} label={`${v}: default · hover · focus · disabled · loading`}>
                <Button variant={v} size="md">
                  Label
                </Button>
                <Button variant={v} size="md" forceState="hover">
                  Label
                </Button>
                <Button variant={v} size="md" forceState="focus">
                  Label
                </Button>
                <Button variant={v} size="md" disabled>
                  Label
                </Button>
                <Button variant={v} size="md" loading>
                  Saving
                </Button>
              </State>
            ))}
            <State label="sizes: sm 36px (44px on touch) · md 44px · lg 48px">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
            </State>
          </div>
        </Block>

        <Block id="st-icon-buttons" title="Icon buttons">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {(["navy", "surface", "primary", "plain"] as const).map((tone) => (
              <State key={tone} label={`${tone}: default · hover · focus · disabled`}>
                <IconButton tone={tone} label="Save">
                  <Heart />
                </IconButton>
                <IconButton tone={tone} label="Save" forceState="hover">
                  <Heart />
                </IconButton>
                <IconButton tone={tone} label="Save" forceState="focus">
                  <Heart />
                </IconButton>
                <IconButton tone={tone} label="Save" disabled>
                  <Heart />
                </IconButton>
              </State>
            ))}
            <State label="pressed (aria-pressed) · sm">
              <IconButton tone="surface" label="Saved" pressed>
                <Heart />
              </IconButton>
              <IconButton tone="plain" label="Saved" pressed>
                <Heart />
              </IconButton>
              <IconButton tone="surface" size="sm" label="Share">
                <Share2 />
              </IconButton>
            </State>
          </div>
        </Block>

        <Block id="st-fields" title="Fields">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <State label="input: default">
              <div className="w-full">
                <Input id="st-in-1" label="Email" icon={<Mail />} placeholder={D.emailPlaceholder} />
              </div>
            </State>
            <State label="input: focus">
              <div className="w-full">
                <Input id="st-in-2" label="Email" icon={<Mail />} placeholder={D.emailPlaceholder} forceState="focus" />
              </div>
            </State>
            <State label="input: error">
              <div className="w-full">
                <Input id="st-in-3" label="Email" icon={<Mail />} defaultValue="selam@" error="Enter a valid email address." />
              </div>
            </State>
            <State label="input: disabled, with hint">
              <div className="w-full">
                <Input id="st-in-4" label="Email" icon={<Mail />} disabled hint="Hints are linked with aria-describedby." />
              </div>
            </State>
            <State label="select: default">
              <div className="w-full">
                <Select id="st-sel-1" label="Location" icon={<MapPin />} options={LOCATIONS} defaultValue={D.location} />
              </div>
            </State>
            <State label="select: focus">
              <div className="w-full">
                <Select id="st-sel-2" label="Location" icon={<MapPin />} options={LOCATIONS} defaultValue={D.location} forceState="focus" />
              </div>
            </State>
            <State label="select: error">
              <div className="w-full">
                <Select id="st-sel-3" label="Location" icon={<MapPin />} options={LOCATIONS} placeholder="Choose a city" error="Choose a location." />
              </div>
            </State>
            <State label="select: disabled">
              <div className="w-full">
                <Select id="st-sel-4" label="Location" icon={<MapPin />} options={LOCATIONS} defaultValue={D.location} disabled />
              </div>
            </State>
            <State label="search bar: default · focus · disabled" className="md:col-span-2 lg:col-span-4">
              <div className="grid w-full gap-4 md:grid-cols-3">
                <SearchBar id="st-sb-1" />
                <SearchBar id="st-sb-2" forceState="focus" />
                <SearchBar id="st-sb-3" disabled />
              </div>
            </State>
            <State label="switch: on · off · focus · disabled" className="md:col-span-2">
              <Switch id="st-sw-1" label="On" defaultChecked />
              <Switch id="st-sw-2" label="Off" />
              <Switch id="st-sw-3" label="Focus" defaultChecked forceState="focus" />
              <Switch id="st-sw-4" label="Disabled" disabled />
            </State>
          </div>
        </Block>

        <Block id="st-chips" title="Chips, pagination and badges">
          <div className="grid gap-6 md:grid-cols-2">
            <State label="chip: default · hover · selected · outline · focus">
              <ChipButton>Nanny</ChipButton>
              <ChipButton forceState="hover">Driver</ChipButton>
              <ChipButton selected>Chef</ChipButton>
              <ChipButton variant="outline">Tutor</ChipButton>
              <ChipButton forceState="focus">Caregiver</ChipButton>
            </State>
            <State label="pagination: middle page · last page (next disabled)">
              <Pagination currentPage={3} totalPages={5} hrefForPage={pageHref} />
              <Pagination currentPage={5} totalPages={5} hrefForPage={pageHref} />
            </State>
            <State label="verification badge: tint">
              <VerificationBadge status="verified" />
              <VerificationBadge status="pending" />
              <VerificationBadge status="rejected" />
              <VerificationBadge status="suspended" />
            </State>
            <State label="verification badge: outline (over photos)">
              <span className="flex flex-wrap gap-2 rounded-card bg-navy-100 p-3">
                <VerificationBadge status="verified" appearance="outline" />
                <VerificationBadge status="pending" appearance="outline" />
                <VerificationBadge status="rejected" appearance="outline" />
                <VerificationBadge status="verified" appearance="outline" size="md" />
              </span>
            </State>
          </div>
        </Block>

        <Block id="st-cards" title="Cards">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <State label="worker card: hover" className="[&>div]:block">
              <WorkerCard worker={D.worker} forceState="hover" />
            </State>
            <State label="worker card: pending verification (saved workers only)" className="[&>div]:block">
              <WorkerCard worker={{ ...D.worker, id: "demo-state-pending", verificationStatus: "pending" }} />
            </State>
            <State label="worker card: no photo" className="[&>div]:block">
              <WorkerCard worker={{ ...D.worker, id: "demo-state-nophoto", photoUrl: null }} />
            </State>
            <div className="flex flex-col gap-6">
              <State label="category tile (tint): default · hover · current">
                <div className="grid w-full grid-cols-3 gap-3">
                  <CategoryCard appearance="tint" slug="nannies" name="Nannies" href={noop} />
                  <CategoryCard appearance="tint" slug="drivers" name="Drivers" href={noop} forceState="hover" />
                  <CategoryCard appearance="tint" slug="chefs" name="Chefs" href={noop} current />
                </div>
              </State>
              <State label="category tile (surface, homepage)">
                <div className="grid w-full grid-cols-3 gap-3">
                  <CategoryCard slug="nannies" name="Nannies" href={noop} />
                  <CategoryCard slug="tutors" name="Tutors" href={noop} forceState="hover" />
                  <CategoryCard slug="caregivers" name="Caregivers" href={noop} current />
                </div>
              </State>
              <State label="stat card: loading" className="[&>div]:block">
                <StatCard icon={<Users />} value="" label="" loading />
              </State>
            </div>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <State label="side card (similar professionals)" className="[&>div]:block">
              <WorkerCard worker={D.worker} layout="side" />
            </State>
            <State label="side card: hover" className="[&>div]:block">
              <WorkerCard worker={D.worker} layout="side" forceState="hover" />
            </State>
            <State label="side card: pending, no photo" className="[&>div]:block">
              <WorkerCard
                worker={{ ...D.worker, id: "demo-state-side", verificationStatus: "pending", photoUrl: null }}
                layout="side"
              />
            </State>
            <State label="profile highlights (verified)" className="[&>div]:block">
              <ProfileHighlights
                worker={{ ...D.worker, bio: "", skills: [], languages: [] }}
                className="sm:grid-cols-1"
              />
            </State>
          </div>
        </Block>

        <Block id="st-admin-ui" title="Admin form and feedback pieces (spec 0011)">
          <AdminPieces />
        </Block>

        <Block id="st-alerts" title="Alerts">
          <div className="grid gap-6 md:grid-cols-2">
            <State label="alert without dismiss" className="[&>div]:block">
              <Alert tone="info" title="Payments are not available yet">
                You can browse workers now; unlocking contacts comes later.
              </Alert>
            </State>
            <State label="form alerts (compact): error · success · info" className="[&>div]:flex-col [&>div]:items-stretch">
              <FormAlert tone="error" title="Could not sign in">
                Check your email and password.
              </FormAlert>
              <FormAlert tone="success">Your changes were saved.</FormAlert>
              <FormAlert tone="info">We sent a link to your email.</FormAlert>
            </State>
          </div>
        </Block>

        <Block id="st-checkout" title="Checkout">
          <div className="flex flex-col gap-12">
            {C.checkouts.map(({ label, checkout }) => (
              <State key={label} label={`checkout: ${label}`} className="[&>div]:block">
                <CheckoutView checkout={checkout} methods={C.methods} />
              </State>
            ))}
            {C.results.map(({ label, purchase }) => (
              <State key={label} label={`payment result: ${label}`} className="[&>div]:block">
                {/* No phone number in demo data: the paid state shows the "missing number" message. */}
                <PaymentResultView purchase={purchase} contact={{ kind: "missing" }} />
              </State>
            ))}
          </div>
        </Block>

        <Block id="st-store" title="Store badges">
          <State label="coming soon: not links, no official artwork (assets needed)">
            <span className="flex flex-wrap gap-3 rounded-card bg-navy p-4">
              <StoreBadge store="googlePlay" />
              <StoreBadge store="appStore" />
            </span>
          </State>
        </Block>

        <Block id="st-type" title="Type scale (real sizes)">
          <ul className="flex flex-col divide-y divide-border rounded-card bg-surface p-6 shadow-card">
            {typeScale.map(([cls, label]) => (
              <li key={cls} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 lg:flex-row lg:items-baseline lg:gap-6">
                <span className="w-56 shrink-0 text-caption text-muted">{label}</span>
                <span className={cn(cls, "min-w-0 break-words text-navy")}>Trusted professionals</span>
              </li>
            ))}
          </ul>
        </Block>

        <Block id="st-tokens" title="Glow, radius and icon size tokens">
          <div className="grid gap-8 lg:grid-cols-[2fr_1fr_1fr]">
            <ul className="grid grid-cols-3 gap-6 sm:grid-cols-5 lg:grid-cols-5">
              {glows.map(([cls, name]) => (
                <li key={name} className="flex flex-col items-center gap-3 text-center">
                  <span className={cn("size-16 rounded-card bg-surface", cls)} />
                  <span className="text-caption text-muted">{name}</span>
                </li>
              ))}
            </ul>
            <ul className="grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-3">
              {radii.map(([cls, name]) => (
                <li key={name} className="flex flex-col items-center gap-2 text-center">
                  <span className={cn("size-14 bg-green-50 ring-1 ring-green", cls)} />
                  <span className="text-caption text-muted">{name}</span>
                </li>
              ))}
            </ul>
            <ul className="flex flex-wrap items-end gap-6">
              {(["size-icon-sm", "size-icon-md", "size-icon-lg", "size-icon-xl"] as const).map((s) => (
                <li key={s} className="flex flex-col items-center gap-2 text-navy">
                  <ShieldCheck aria-hidden="true" className={s} />
                  <span className="text-caption text-muted">{s.replace("size-", "")}</span>
                </li>
              ))}
            </ul>
          </div>
        </Block>
      </div>
    </main>
  );
}
