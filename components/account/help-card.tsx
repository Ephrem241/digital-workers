import { ArrowRight, Headset } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";

/** "Need Help?" with a link to the support tickets (spec 0019). No support claims we can't keep. */
export function HelpCard() {
  const t = ACCOUNT_TEXT.overview.help;
  return (
    <section aria-labelledby="help-title" className="flex flex-col gap-5 rounded-card bg-green-50 p-5 shadow-card ring-1 ring-border/50">
      <div className="flex items-start gap-4">
        <Headset aria-hidden="true" className="size-10 shrink-0 text-green" />
        <div className="flex flex-col gap-1">
          <h2 id="help-title" className="text-h4 font-bold text-navy">
            {t.title}
          </h2>
          <p className="text-small text-text">{t.text}</p>
        </div>
      </div>
      <ButtonLink href={ROUTES.accountSupport} fullWidth trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}>
        {t.cta}
      </ButtonLink>
    </section>
  );
}
