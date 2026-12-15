import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import { ContentPage } from "@/components/layout/content-page";
import { PAGES_TEXT, ROUTES } from "@/lib/constants";

const t = PAGES_TEXT.faqs;

export const metadata: Metadata = { title: t.metaTitle, description: t.intro };

/** Questions are native <details>: keyboard accessible without JavaScript. */
export default function FaqsPage() {
  return (
    <ContentPage href={ROUTES.faqs} title={t.title} intro={t.intro}>
      <ul className="flex flex-col gap-3">
        {t.items.map((item) => (
          <li key={item.q}>
            <details className="group rounded-card border border-border bg-surface shadow-card">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-card px-5 py-3 text-body font-bold text-navy [&::-webkit-details-marker]:hidden">
                {item.q}
                <ChevronDown
                  aria-hidden="true"
                  className="size-5 shrink-0 text-green transition-transform group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <p className="px-5 pb-5 text-body text-text">{item.a}</p>
            </details>
          </li>
        ))}
      </ul>
    </ContentPage>
  );
}
