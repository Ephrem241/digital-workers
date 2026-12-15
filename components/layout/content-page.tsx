import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { Alert } from "@/components/ui/alert";
import { Container } from "@/components/ui/container";
import { BROWSE_TEXT, NAV_TEXT, PAGES_TEXT, ROUTES, type PageSection } from "@/lib/constants";

export type ContentPageProps = {
  /** href of this page, to mark it in the navigation. */
  href: string;
  title: string;
  intro: string;
  /** Shows a "Draft" notice and the last updated date (Privacy, Terms). */
  draft?: { lastUpdated: string };
  children: ReactNode;
};

/**
 * Layout for simple information pages (About, FAQs, Contact, Privacy,
 * Terms): header, a title band with a breadcrumb, a 720px text column, footer.
 */
export function ContentPage({ href, title, intro, draft, children }: ContentPageProps) {
  return (
    <>
      <SiteHeader currentHref={href} />
      <main id="main" className="flex-1 pb-16 lg:pb-24">
        <div className="border-b border-border bg-surface py-8 lg:py-12">
          <Container className="flex flex-col gap-3">
            <nav aria-label={BROWSE_TEXT.breadcrumbLabel}>
              <ol className="flex items-center gap-1 text-small text-muted">
                <li>
                  <Link href={ROUTES.home} className="rounded-sm hover:text-green-700 hover:underline">
                    {NAV_TEXT.links[0].label}
                  </Link>
                </li>
                <li aria-hidden="true">
                  <ChevronRight className="size-4" />
                </li>
                <li aria-current="page" className="font-semibold text-navy">
                  {title}
                </li>
              </ol>
            </nav>
            <h1 className="text-h2">{title}</h1>
            <p className="max-w-2xl text-body-lg text-muted">{intro}</p>
            {draft && <p className="text-small text-muted">{PAGES_TEXT.lastUpdated(draft.lastUpdated)}</p>}
          </Container>
        </div>
        <Container className="pt-8 lg:pt-12">
          <div className="flex max-w-[720px] flex-col gap-8">
            {draft && (
              <Alert tone="info" title={PAGES_TEXT.draftTitle}>
                {PAGES_TEXT.draftText}
              </Alert>
            )}
            {children}
          </div>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}

/** Headed sections of plain paragraphs. */
export function ProseSections({ sections }: { sections: readonly PageSection[] }) {
  return (
    <>
      {sections.map((section) => (
        <section key={section.heading} className="flex flex-col gap-3">
          <h2 className="text-h4 font-bold text-navy">{section.heading}</h2>
          {section.paragraphs.map((p) => (
            <p key={p} className="text-body text-text">
              {p}
            </p>
          ))}
        </section>
      ))}
    </>
  );
}
