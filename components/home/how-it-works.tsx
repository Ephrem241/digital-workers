import { ChevronRight, Handshake, LockKeyhole, Search } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT } from "@/lib/constants";

const icons = [Search, LockKeyhole, Handshake] as const;

/*
 * Phones and tablets: the three steps side by side in one row, each with its
 * number on top and chevrons between them, as in the approved mobile design.
 * The step descriptions appear from lg up, where the steps have room.
 */
export function HowItWorks() {
  const t = HOME_TEXT.howItWorks;
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-20 pb-8 sm:pb-12 lg:pb-16">
      <Container className="flex flex-col gap-4 sm:gap-8 lg:gap-10">
        <SectionHeading id="how-title" title={t.title} align="center" rules />
        <ol className="grid grid-cols-3 gap-2 sm:gap-4">
          {t.steps.map((step, i) => {
            const Icon = icons[i];
            return (
              <li
                key={step.title}
                className="relative flex flex-col items-center gap-2 px-1 text-center sm:gap-3 lg:px-6"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-green text-small font-extrabold text-white sm:size-9 sm:text-body"
                >
                  {i + 1}
                </span>
                <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-3 sm:text-left">
                  <span
                    aria-hidden="true"
                    className={
                      i === 0
                        ? "inline-flex size-10 shrink-0 items-center justify-center text-green"
                        : "inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-green text-white"
                    }
                  >
                    <Icon className={i === 0 ? "size-8" : "size-5"} strokeWidth={2.5} />
                  </span>
                  <h3 className="text-small leading-tight font-bold text-navy sm:text-body">{step.title}</h3>
                </div>
                <p className="hidden max-w-60 text-small text-muted lg:block">{step.text}</p>
                {i < t.steps.length - 1 && (
                  <ChevronRight
                    aria-hidden="true"
                    className="absolute top-12 -right-2.5 size-5 text-muted sm:top-14 sm:-right-3 sm:size-6"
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
