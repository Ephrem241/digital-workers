import { ChevronRight, CreditCard, Phone, Search } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT } from "@/lib/constants";

const icons = [Search, CreditCard, Phone] as const;

export function HowItWorks() {
  const t = HOME_TEXT.howItWorks;
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-20 pb-12 lg:pb-16">
      <Container className="flex flex-col gap-8 lg:gap-10">
        <SectionHeading id="how-title" title={t.title} align="center" rules />
        <ol className="grid gap-6 md:grid-cols-3 md:gap-4">
          {t.steps.map((step, i) => {
            const Icon = icons[i];
            return (
              <li key={step.title} className="relative flex items-start gap-4 md:justify-center md:pr-8">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-green text-body font-extrabold text-white"
                >
                  {i + 1}
                </span>
                <Icon aria-hidden="true" className="mt-1 size-9 shrink-0 text-navy" strokeWidth={2.25} />
                <div className="flex max-w-56 flex-col gap-1">
                  <h3 className="text-body font-bold text-navy">{step.title}</h3>
                  <p className="text-small text-muted">{step.text}</p>
                </div>
                {i < t.steps.length - 1 && (
                  <ChevronRight
                    aria-hidden="true"
                    className="absolute top-3 right-0 hidden size-6 text-navy md:block"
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
