import { ChevronRight, CreditCard, Phone, Search } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT } from "@/lib/constants";

const icons = [Search, CreditCard, Phone] as const;

export function HowItWorks() {
  const t = HOME_TEXT.howItWorks;
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="scroll-mt-20 bg-surface py-14 lg:py-20"
    >
      <Container className="flex flex-col gap-10">
        <SectionHeading id="how-title" title={t.title} description={t.description} align="center" />
        <ol className="grid gap-8 lg:grid-cols-3 lg:gap-4">
          {t.steps.map((step, i) => {
            const Icon = icons[i];
            return (
              <li key={step.title} className="relative flex items-start gap-4 lg:pr-10">
                <span className="relative inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-green-50 text-green">
                  <Icon aria-hidden="true" className="size-7" />
                  <span className="absolute -top-1 -left-1 inline-flex size-6 items-center justify-center rounded-full bg-green text-caption font-bold text-white">
                    {i + 1}
                  </span>
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="text-h4">{step.title}</h3>
                  <p className="text-small text-muted">{step.text}</p>
                </div>
                {i < t.steps.length - 1 && (
                  <ChevronRight
                    aria-hidden="true"
                    className="absolute top-4 right-2 hidden size-6 text-subtle lg:block"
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
