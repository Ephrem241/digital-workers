import { ChevronRight, CreditCard, Phone, Search } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT } from "@/lib/constants";

const icons = [Search, CreditCard, Phone] as const;

export function HowItWorks() {
  const t = HOME_TEXT.howItWorks;
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-20 pb-10 sm:pb-12 lg:pb-16">
      <Container className="flex flex-col gap-5 sm:gap-8 lg:gap-10">
        <SectionHeading id="how-title" title={t.title} align="center" rules />
        {/* Phones and tablets: one card, steps joined by a line. From lg up: three columns. */}
        <ol className="grid rounded-card bg-surface p-5 shadow-md ring-1 ring-border/60 sm:p-6 lg:grid-cols-3 lg:gap-4 lg:bg-transparent lg:p-0 lg:shadow-none lg:ring-0">
          {t.steps.map((step, i) => {
            const Icon = icons[i];
            return (
              <li key={step.title} className="relative flex items-start gap-4 pb-6 last:pb-0 lg:justify-center lg:pr-8 lg:pb-0">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-green text-body font-extrabold text-white"
                >
                  {i + 1}
                </span>
                <Icon aria-hidden="true" className="mt-1.5 size-7 shrink-0 text-navy sm:mt-1 sm:size-9" strokeWidth={2.25} />
                <div className="flex min-w-0 flex-col gap-1 lg:max-w-56">
                  <h3 className="text-body font-bold text-navy">{step.title}</h3>
                  <p className="text-small text-muted">{step.text}</p>
                </div>
                {i < t.steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-11 bottom-1 left-[17px] w-0.5 rounded-full bg-green-100 lg:hidden"
                  />
                )}
                {i < t.steps.length - 1 && (
                  <ChevronRight
                    aria-hidden="true"
                    className="absolute top-3 right-0 hidden size-6 text-navy lg:block"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </Container>
    </section>
  );
}
