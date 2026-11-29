import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";
import { CategoryCard } from "@/components/categories/category-card";
import { Logo } from "@/components/layout/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { IconCircle } from "@/components/ui/icon-circle";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { SectionHeading } from "@/components/ui/section-heading";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { PriceLabel } from "@/components/workers/price-label";
import { VerificationBadge } from "@/components/workers/verification-badge";
import { SITE } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

// Internal reference page for developers. Not part of the public site.
const swatches = [
  { name: "Primary Navy", token: "navy", hex: "#0B2345", className: "bg-navy" },
  { name: "Primary Green", token: "green", hex: "#07864B", className: "bg-green" },
  { name: "Accent Green", token: "accent", hex: "#10B981", className: "bg-accent" },
  { name: "Background", token: "background", hex: "#F8FAFC", className: "bg-background" },
  { name: "Surface", token: "surface", hex: "#FFFFFF", className: "bg-surface" },
  { name: "Text", token: "text", hex: "#1F2937", className: "bg-text" },
  { name: "Muted Text", token: "muted", hex: "#64748B", className: "bg-muted" },
  { name: "Border", token: "border", hex: "#E2E8F0", className: "bg-border" },
  { name: "Success", token: "success", hex: "#16A34A", className: "bg-success" },
  { name: "Warning", token: "warning", hex: "#F59E0B", className: "bg-warning" },
  { name: "Error", token: "error", hex: "#DC2626", className: "bg-error" },
] as const;

const typeScale = [
  { label: "Display", className: "text-display", size: "64 / 40px" },
  { label: "H1", className: "text-h1", size: "56 / 36px" },
  { label: "H2", className: "text-h2", size: "40 / 30px" },
  { label: "H3", className: "text-h3", size: "28 / 24px" },
  { label: "H4", className: "text-h4", size: "20 / 18px" },
  { label: "Body", className: "text-body", size: "16px" },
  { label: "Small", className: "text-small", size: "14px" },
  { label: "Caption", className: "text-caption", size: "12px" },
] as const;

// Sample labels for the showcase only. Real categories come from the database.
const sampleCategories = [
  { slug: "nannies", name: "Nannies" },
  { slug: "drivers", name: "Drivers" },
  { slug: "delivery-workers", name: "Delivery" },
  { slug: "houseworkers", name: "Houseworkers" },
  { slug: "chefs", name: "Chefs" },
  { slug: "tutors", name: "Tutors" },
  { slug: "caregivers", name: "Caregivers" },
  { slug: "other-professionals", name: "Others" },
] as const;

const sampleLocations = [
  { value: "addis-ababa", label: "Addis Ababa" },
  { value: "adama", label: "Adama" },
  { value: "bahir-dar", label: "Bahir Dar" },
  { value: "hawassa", label: "Hawassa" },
] as const;

const features = [
  { icon: <Search />, title: "Find professionals" },
  { icon: <ShieldCheck />, title: "Verified by our team" },
  { icon: <Lock />, title: "Pay per contact" },
  { icon: <Zap />, title: "Instant access after payment" },
] as const;

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <SectionHeading id={id} title={title} as="h3" />
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="py-10 lg:py-16">
      <Container className="flex flex-col gap-16">
        <header className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3">
            <Logo />
            <h1 className="text-h1">Design system</h1>
            <p className="text-body-lg max-w-2xl text-muted">
              {SITE.slogan} Tokens live in <code>app/globals.css</code>;
              components in <code>components/ui</code>. This page is only
              available in development.
            </p>
          </div>
          <div className="rounded-card bg-navy p-6">
            <Logo theme="dark" />
          </div>
        </header>

        <Section id="colors" title="Colour palette">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {swatches.map((s) => (
              <li key={s.token} className="flex flex-col gap-2">
                <span className={`h-16 rounded-card border border-border ${s.className}`} />
                <span className="text-small font-semibold text-navy">{s.name}</span>
                <span className="text-caption text-muted">
                  {s.token} · {s.hex}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="type" title="Typography (Manrope)">
          <Card className="flex flex-col divide-y divide-border">
            {typeScale.map((t) => (
              <div
                key={t.label}
                className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-6"
              >
                <span className="text-caption w-32 shrink-0 text-muted">
                  {t.label} · {t.size}
                </span>
                <span className={`${t.className} text-navy`}>Trusted professionals</span>
              </div>
            ))}
          </Card>
        </Section>

        <div className="grid gap-16 lg:grid-cols-2 lg:gap-10">
          <Section id="buttons" title="Buttons">
            <Card className="flex flex-col gap-6">
              <div className="flex flex-wrap gap-3">
                <Button trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}>
                  Primary button
                </Button>
                <Button variant="navy">Navy button</Button>
                <Button variant="secondary">Secondary button</Button>
                <Button variant="outline">Outline button</Button>
                <Button variant="ghost">Ghost button</Button>
                <Button disabled>Disabled button</Button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm">Small · 36px</Button>
                <Button size="md">Medium · 44px</Button>
                <Button size="lg">Large · 48px</Button>
              </div>
            </Card>
          </Section>

          <Section id="badges" title="Badges and status">
            <Card className="flex flex-col gap-6">
              <div className="flex flex-wrap gap-3">
                <VerificationBadge status="verified" />
                <VerificationBadge status="pending" />
                <VerificationBadge status="rejected" />
                <VerificationBadge status="suspended" />
              </div>
              <div className="flex flex-wrap gap-3">
                <Badge tone="info" icon={<Star />}>Info</Badge>
                <Badge tone="warning" icon={<Sparkles />}>New</Badge>
                <Badge tone="success" icon={<BadgeCheck />}>Completed</Badge>
                <Badge>Neutral</Badge>
              </div>
              <div className="flex items-center gap-4">
                <PriceLabel amountSantim={5000} />
                <PriceLabel amountSantim={15000} size="lg" />
              </div>
            </Card>
          </Section>

          <Section id="forms" title="Form fields">
            <Card className="flex flex-col gap-5">
              <Input
                id="ds-search"
                label="Profession"
                placeholder="Search for a profession…"
                icon={<Search />}
              />
              <Select
                id="ds-location"
                label="Location"
                icon={<MapPin />}
                options={sampleLocations}
                defaultValue="addis-ababa"
              />
              <Input
                id="ds-email"
                label="Email"
                type="email"
                defaultValue="not-an-email"
                error="Enter a valid email address."
              />
              <Input
                id="ds-disabled"
                label="Disabled field"
                disabled
                hint="Hints are linked with aria-describedby."
              />
              <Switch id="ds-switch" label="Show only verified workers" defaultChecked />
            </Card>
          </Section>

          <Section id="cards" title="Cards and pagination">
            <Card elevated className="flex items-start gap-4">
              <IconCircle size="lg">
                <ShieldCheck />
              </IconCircle>
              <div className="flex flex-col gap-1">
                <h4 className="text-h4">Trusted and verified</h4>
                <p className="text-small text-muted">
                  Each worker&apos;s information is checked by our team before
                  the profile is marked verified.
                </p>
              </div>
            </Card>
            <ul className="grid gap-4 sm:grid-cols-2">
              {features.map((f) => (
                <li key={f.title} className="flex items-center gap-3">
                  <IconCircle>{f.icon}</IconCircle>
                  <span className="font-semibold text-navy">{f.title}</span>
                </li>
              ))}
            </ul>
            <Pagination
              currentPage={1}
              totalPages={3}
              hrefForPage={(p) => `/design-system?page=${p}`}
            />
          </Section>
        </div>

        <Section id="categories" title="Category tiles">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
            {sampleCategories.map((c) => (
              <li key={c.slug}>
                <CategoryCard slug={c.slug} name={c.name} href="#categories" />
              </li>
            ))}
          </ul>
        </Section>
      </Container>
    </main>
  );
}
