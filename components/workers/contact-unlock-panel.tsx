import { CircleCheck, Lock, Phone } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatPhone, telHref, type ContactAccess } from "@/lib/contact-unlock";
import { PROFILE_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { UnlockContactForm } from "./unlock-contact-form";

export type ContactUnlockPanelProps = {
  workerId: string;
  /** Price in santim, read from the server. Display only; never sent back as the amount to charge. */
  priceSantim: number;
  /** Decided on the server for this customer. null while it loads. */
  access: ContactAccess | null;
};

/**
 * The contact box on a worker profile. The state comes from the database
 * (see lib/services/contacts.ts); the phone number reaches this component only
 * when the database says the customer bought it. There is no simulated
 * success: until a payment provider is integrated, unlocking ends at
 * "Payments are not available yet".
 */
export function ContactUnlockPanel({ workerId, priceSantim, access }: ContactUnlockPanelProps) {
  const t = PROFILE_TEXT.contact;
  const unlocked = access?.kind === "unlocked" ? access : null;

  return (
    <Card
      elevated
      className="flex flex-col gap-5"
      role="region"
      aria-labelledby="contact-title"
      aria-busy={access === null || undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="contact-title" className="text-h4">
          {t.title}
        </h2>
        {unlocked && (
          <Badge tone="success" icon={<CircleCheck />}>
            {t.unlockedLabel}
          </Badge>
        )}
      </div>

      <dl className="flex flex-col gap-4">
        {!unlocked && (
          <div className="flex items-end justify-between gap-3">
            <dt className="text-small text-muted">{t.priceLabel}</dt>
            <dd className="text-h3 font-bold whitespace-nowrap text-navy tabular-nums">
              {formatEtb(priceSantim)}
            </dd>
          </div>
        )}
        <div
          className={
            unlocked
              ? "flex flex-wrap items-center justify-between gap-3 rounded-control border border-green bg-green-50 px-4 py-3"
              : "flex items-center justify-between gap-3 rounded-control border border-dashed border-border bg-background px-4 py-3"
          }
        >
          <dt className="flex items-center gap-2 text-small whitespace-nowrap text-muted">
            <Phone aria-hidden="true" className="size-4 text-navy" />
            {t.phoneLabel}
          </dt>
          {unlocked ? (
            <dd className="text-body font-bold text-navy tabular-nums">{formatPhone(unlocked.phoneE164)}</dd>
          ) : (
            <dd className="flex items-center gap-1.5 text-small font-semibold text-navy">
              <Lock aria-hidden="true" className="size-4" />
              {t.phoneHidden}
            </dd>
          )}
        </div>
      </dl>

      <PanelAction workerId={workerId} access={access} />

      {!unlocked && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <h3 className="text-small font-semibold text-navy">{t.pointsLabel}</h3>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-small text-muted marker:font-semibold marker:text-green">
            {t.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  );
}

function PanelAction({ workerId, access }: { workerId: string; access: ContactAccess | null }) {
  const t = PROFILE_TEXT.contact;
  const lockIcon = <Lock aria-hidden="true" className="size-4" />;

  if (access === null) {
    return (
      <Button fullWidth disabled leadingIcon={lockIcon}>
        {t.pending}
      </Button>
    );
  }

  switch (access.kind) {
    case "unconfigured":
      return (
        <div className="flex flex-col gap-3">
          <Button fullWidth disabled aria-describedby="unlock-unavailable" leadingIcon={lockIcon}>
            {t.unlock}
          </Button>
          <div id="unlock-unavailable">
            <FormAlert tone="info" title={t.unavailableTitle}>
              {t.accountsUnavailable}
            </FormAlert>
          </div>
        </div>
      );

    case "signed-out":
      return (
        <div className="flex flex-col gap-2">
          <ButtonLink
            href={ROUTES.loginThen(ROUTES.workerContact(workerId))}
            fullWidth
            aria-describedby="unlock-login-first"
            leadingIcon={lockIcon}
          >
            {t.unlock}
          </ButtonLink>
          <p id="unlock-login-first" className="text-center text-small text-muted">
            {t.loginFirst}
          </p>
        </div>
      );

    case "locked":
      return <UnlockContactForm workerId={workerId} />;

    case "unlocked": {
      const href = telHref(access.phoneE164);
      const display = formatPhone(access.phoneE164);
      return (
        <div className="flex flex-col gap-3">
          {href && (
            <ButtonLink
              href={href}
              fullWidth
              leadingIcon={<Phone aria-hidden="true" className="size-4" />}
            >
              {t.call(display)}
            </ButtonLink>
          )}
          <p className="text-small text-muted">{t.unlockedText}</p>
        </div>
      );
    }

    case "missing":
    case "rate-limited":
    case "error": {
      const msg = t.access[access.kind];
      return (
        <FormAlert tone={access.kind === "missing" ? "info" : "error"} title={msg.title}>
          {msg.text}
        </FormAlert>
      );
    }
  }
}
