import { BookmarkCheck, LockKeyhole, Search, ShieldCheck } from "lucide-react";
import { Container } from "@/components/ui/container";
import { IconCircle } from "@/components/ui/icon-circle";
import { SectionHeading } from "@/components/ui/section-heading";
import { HOME_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

// Decorative icons, in the order of HOME_TEXT.whyChoose.items.
const icons = [ShieldCheck, Search, LockKeyhole, BookmarkCheck] as const;

/**
 * "Why Choose Digital Workers?": four true statements about the platform in
 * one row from xl up (2×2 on tablets and small laptops, stacked on phones), separated by thin
 * dividers, as in the approved desktop design. No cards or shadows.
 */
export function WhyChoose() {
  const t = HOME_TEXT.whyChoose;
  return (
    <section aria-labelledby="why-title" className="pb-8 sm:pb-12 lg:pb-16">
      <Container className="flex flex-col gap-6 sm:gap-8">
        <SectionHeading id="why-title" title={t.title} align="center" rules />
        <ul className="grid gap-5 sm:grid-cols-2 sm:gap-y-8 xl:grid-cols-4 xl:gap-0">
          {t.items.map((item, i) => {
            const Icon = icons[i] ?? ShieldCheck;
            return (
              <li
                key={item.title}
                className={cn(
                  "flex items-start gap-4 xl:px-6",
                  i > 0 && "xl:border-l xl:border-border",
                  i === 0 && "xl:pl-0",
                )}
              >
                <IconCircle size="lg">
                  <Icon />
                </IconCircle>
                <div className="flex flex-col gap-1">
                  <h3 className="text-body font-bold text-navy">{item.title}</h3>
                  <p className="text-small text-muted">{item.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
