import type { ReactNode } from "react";
import { Ban, Check, Clock, Phone, SearchCheck, Undo2, X } from "lucide-react";
import { CopyButton } from "@/components/account/copy-button";
import { FormAlert } from "@/components/forms/form-alert";
import { ButtonLink } from "@/components/ui/button";
import type { PurchaseDetail } from "@/lib/account";
import { paymentResult, type PaymentResult } from "@/lib/checkout";
import { formatPhone, telHref, type ContactAccess } from "@/lib/contact-unlock";
import { ACCOUNT_TEXT, CHECKOUT_TEXT, PROFILE_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { CheckAgainButton } from "./check-again-button";
import { CheckoutSteps } from "./checkout-steps";
import { CheckoutPhoto, CheckoutWorkerName } from "./checkout-worker";

const t = CHECKOUT_TEXT.result;

// White glyphs sit only on green (4.65:1) and error (4.8:1).
const LOOK: Record<PaymentResult, { icon: ReactNode; tone: string }> = {
  pending: { icon: <Clock />, tone: "bg-warning-50 text-navy" },
  paid: { icon: <Check strokeWidth={3} />, tone: "bg-green text-white shadow-glow-green" },
  failed: { icon: <X strokeWidth={3} />, tone: "bg-error text-white" },
  cancelled: { icon: <Ban />, tone: "bg-surface-muted text-navy" },
  review: { icon: <SearchCheck />, tone: "bg-warning-50 text-navy" },
  refunded: { icon: <Undo2 />, tone: "bg-navy-50 text-navy" },
};

/**
 * What happened to one payment, from the stored payment only. The phone
 * number is passed in separately, read live, and only for a paid contact.
 */
export function PaymentResultView({
  purchase: p,
  contact,
}: {
  purchase: PurchaseDetail;
  /** null unless the payment is paid. */
  contact: ContactAccess | null;
}) {
  const result = paymentResult(p);
  const look = LOOK[result];
  const state = t.states[result];
  const name = p.worker?.displayName ?? ACCOUNT_TEXT.purchases.removedWorker;

  return (
    <div className="flex flex-col gap-8">
      <CheckoutSteps current="confirmation" />

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <div className="flex flex-col items-center gap-4 text-center">
          <span
            aria-hidden="true"
            className={cn("flex size-20 items-center justify-center rounded-full [&_svg]:size-10", look.tone)}
          >
            {look.icon}
          </span>
          <div className="flex flex-col gap-2">
            <h1 className="text-h1 font-bold text-navy">{state.title}</h1>
            <p className="mx-auto max-w-xl text-body text-text">{state.text}</p>
          </div>
        </div>

        <div
          className={cn(
            "flex items-center gap-4 rounded-card p-4 sm:p-5",
            result === "paid" ? "bg-green-50" : "bg-surface shadow-card ring-1 ring-border/60",
          )}
        >
          <CheckoutPhoto
            name={name}
            photo={p.worker?.photo ?? null}
            sizes="96px"
            className="size-20 sm:size-24"
            onTint={result === "paid"}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="text-h4 font-bold break-words">
              <CheckoutWorkerName name={name} verified={p.worker?.verified ?? false} />
            </h2>
            {p.worker && (
              <p className="text-small break-words text-text">
                {[p.worker.profession, p.location].filter(Boolean).join(" • ")}
              </p>
            )}
          </div>
          <p className="text-h4 font-bold whitespace-nowrap text-navy tabular-nums">
            <span className="sr-only">{t.amount}: </span>
            {formatEtb(p.amountSantim)}
          </p>
        </div>

        {result === "paid" && contact && <PaidContact name={name} contact={contact} />}

        <dl className="flex flex-col gap-1 rounded-card bg-surface p-4 shadow-card ring-1 ring-border/60 sm:p-5">
          <dt className="text-small font-semibold text-muted">{t.reference}</dt>
          <dd className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-small break-all text-navy">{p.reference}</span>
            <CopyButton
              value={p.reference}
              label={ACCOUNT_TEXT.contactActions.copy}
              ariaLabel={t.copyReference}
              copiedText={t.copied}
              failedText={ACCOUNT_TEXT.contactActions.copyFailed}
            />
          </dd>
          <dd className="text-caption text-text">{t.referenceHint}</dd>
        </dl>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
          <Actions result={result} purchase={p} />
        </div>
      </div>
    </div>
  );
}

function PaidContact({ name, contact }: { name: string; contact: ContactAccess }) {
  if (contact.kind !== "unlocked") {
    const key = contact.kind === "missing" || contact.kind === "rate-limited" ? contact.kind : "error";
    const msg = PROFILE_TEXT.contact.access[key];
    return (
      <FormAlert tone={key === "missing" ? "info" : "error"} title={msg.title}>
        {msg.text}
      </FormAlert>
    );
  }
  const a = ACCOUNT_TEXT.contactActions;
  const display = formatPhone(contact.phoneE164);
  const href = telHref(contact.phoneE164);
  return (
    <div className="flex flex-col gap-4 rounded-card bg-surface p-4 shadow-card ring-1 ring-border/60 sm:p-5">
      <dl className="flex flex-col gap-1">
        <dt className="text-small font-semibold text-muted">{t.phone}</dt>
        <dd className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-h3 font-bold text-navy tabular-nums">{display}</span>
          <CopyButton
            value={display}
            label={a.copy}
            ariaLabel={a.copyLabel(name)}
            copiedText={a.copied}
            failedText={a.copyFailed}
          />
        </dd>
      </dl>
      {href && (
        <ButtonLink
          href={href}
          fullWidth
          aria-label={a.callLabel(name, display)}
          leadingIcon={<Phone aria-hidden="true" />}
        >
          {t.call}
        </ButtonLink>
      )}
    </div>
  );
}

function Actions({ result, purchase: p }: { result: PaymentResult; purchase: PurchaseDetail }) {
  const history = (
    <ButtonLink href={ROUTES.accountPurchases} variant="outline">
      {t.history}
    </ButtonLink>
  );
  switch (result) {
    case "paid":
      return (
        <ButtonLink href={ROUTES.accountContacts} variant="outline">
          {CHECKOUT_TEXT.openContacts}
        </ButtonLink>
      );
    case "pending":
      return (
        <>
          <CheckAgainButton />
          {history}
        </>
      );
    case "failed":
    case "cancelled":
      return (
        <>
          {p.worker?.isListed && <ButtonLink href={ROUTES.checkout(p.worker.id)}>{t.tryAgain}</ButtonLink>}
          {history}
        </>
      );
    case "review":
      return (
        <>
          <ButtonLink href={ROUTES.contact}>{t.contactUs}</ButtonLink>
          {history}
        </>
      );
    case "refunded":
      return (
        <>
          {p.hasContact && <ButtonLink href={ROUTES.accountContacts}>{CHECKOUT_TEXT.openContacts}</ButtonLink>}
          {history}
        </>
      );
  }
}
