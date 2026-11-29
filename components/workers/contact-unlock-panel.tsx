import { CircleAlert, Lock, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PROFILE_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";

export type ContactUnlockPanelProps = {
  /** Price in santim, read from the server. Display only; never sent back as the amount to charge. */
  priceSantim: number;
};

/**
 * The contact box on a worker profile.
 *
 * Only the "payments not available" state exists: no payment provider is
 * integrated yet, so the button is disabled and nothing is simulated. Build
 * step 5 adds the server-decided states (signed out, locked, processing,
 * unlocked, failed). The phone number is never passed to this component
 * until the server has confirmed a purchase.
 */
export function ContactUnlockPanel({ priceSantim }: ContactUnlockPanelProps) {
  const t = PROFILE_TEXT.contact;

  return (
    <Card
      elevated
      className="flex flex-col gap-5"
      role="region"
      aria-labelledby="contact-title"
    >
      <h2 id="contact-title" className="text-h4">
        {t.title}
      </h2>

      <dl className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <dt className="text-small text-muted">{t.priceLabel}</dt>
          <dd className="text-h3 font-bold whitespace-nowrap text-navy tabular-nums">
            {formatEtb(priceSantim)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-control border border-dashed border-border bg-background px-4 py-3">
          <dt className="flex items-center gap-2 text-small whitespace-nowrap text-muted">
            <Phone aria-hidden="true" className="size-4 text-navy" />
            {t.phoneLabel}
          </dt>
          <dd className="flex items-center gap-1.5 text-small font-semibold text-navy">
            <Lock aria-hidden="true" className="size-4" />
            {t.phoneHidden}
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-3">
        <Button
          fullWidth
          disabled
          aria-describedby="unlock-unavailable"
          leadingIcon={<Lock aria-hidden="true" className="size-4" />}
        >
          {t.unlock}
        </Button>
        <div
          id="unlock-unavailable"
          className="flex gap-3 rounded-control bg-warning-50 p-3 text-small text-navy"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
          <p>
            <strong className="block font-semibold">{t.unavailableTitle}</strong>
            {t.unavailableText}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <h3 className="text-small font-semibold text-navy">{t.pointsLabel}</h3>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-small text-muted marker:font-semibold marker:text-green">
          {t.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      </div>
    </Card>
  );
}
