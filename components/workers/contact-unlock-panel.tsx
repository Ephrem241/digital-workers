import { CircleCheck, Lock, Phone, ShieldCheck } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { formatPhone, telHref, type ContactAccess } from "@/lib/contact-unlock";
import { PROFILE_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";

export type ContactUnlockPanelProps = {
  workerId: string;
  /** First name for the intro line ("Get Selam's phone number…"). */
  workerName: string;
  /** Price in santim, read from the server. Display only; never sent back as the amount to charge. */
  priceSantim: number;
  /** Decided on the server for this customer. null while it loads. */
  access: ContactAccess | null;
};

/**
 * The contact box on a worker profile. The state comes from the database
 * (see lib/services/contacts.ts); the phone number reaches this component only
 * when the database says the customer bought it. "Unlock Contact" goes to
 * checkout, which says "Payments are not available yet" until a payment
 * provider is integrated.
 */
export function ContactUnlockPanel({ workerId, workerName, priceSantim, access }: ContactUnlockPanelProps) {
  const t = PROFILE_TEXT.contact;
  const unlocked = access?.kind === "unlocked" ? access : null;

  return (
    <section
      className="flex flex-col gap-5 rounded-card border border-border bg-surface p-6 shadow-card"
      aria-labelledby="contact-title"
      aria-busy={access === null || undefined}
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="contact-title" className="text-h3 font-bold">
            {unlocked ? t.unlockedTitle : t.title}
          </h2>
          {unlocked && (
            <Badge tone="success" icon={<CircleCheck />}>
              {t.unlockedLabel}
            </Badge>
          )}
        </div>
        {!unlocked && <p className="text-muted">{t.intro(workerName)}</p>}
      </div>

      {unlocked ? (
        <dl className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-green bg-green-50 px-4 py-3">
          <dt className="flex items-center gap-2 text-small whitespace-nowrap text-text">
            <Phone aria-hidden="true" className="size-4 text-navy" />
            {t.phoneLabel}
          </dt>
          <dd className="text-body font-bold text-navy tabular-nums">{formatPhone(unlocked.phoneE164)}</dd>
        </dl>
      ) : (
        <p className="flex flex-col">
          <span className="sr-only">{t.priceLabel}: </span>
          <span className="text-h1 font-extrabold whitespace-nowrap text-green tabular-nums">
            {formatEtb(priceSantim)}
          </span>
        </p>
      )}

      <PanelAction workerId={workerId} access={access} />

      {!unlocked && (
        <p className="flex items-center justify-center gap-2 border-t border-border pt-4 text-caption font-semibold text-navy">
          <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-green" />
          {t.footer}
        </p>
      )}
    </section>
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
      return (
        <ButtonLink href={ROUTES.checkout(workerId)} fullWidth leadingIcon={lockIcon}>
          {t.unlock}
        </ButtonLink>
      );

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
