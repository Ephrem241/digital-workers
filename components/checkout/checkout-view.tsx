import type { ReactNode } from "react";
import {
  CircleCheck,
  Clock,
  CreditCard,
  Info,
  KeyRound,
  Lock,
  LockKeyhole,
  ReceiptText,
  SearchX,
  Shield,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Button, ButtonLink } from "@/components/ui/button";
import type { Checkout, CheckoutWorker, PaymentMethod } from "@/lib/checkout";
import { CHECKOUT_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { CheckoutSteps } from "./checkout-steps";
import { CheckoutPhoto, CheckoutWorkerCard } from "./checkout-worker";

const t = CHECKOUT_TEXT;
const PANEL = "rounded-card bg-surface shadow-card ring-1 ring-border/60";
const FACT_ICONS: readonly LucideIcon[] = [CircleCheck, LockKeyhole, KeyRound, ShieldCheck];

/** The shield, title and intro at the top of checkout. */
export function CheckoutHeading({ title = t.title, text }: { title?: string; text?: string }) {
  return (
    <div className="flex items-center gap-4 sm:gap-6">
      <span
        aria-hidden="true"
        className="relative flex size-14 shrink-0 items-center justify-center text-white sm:size-20"
      >
        <Shield className="absolute inset-0 size-full fill-green text-green" />
        <LockKeyhole className="relative size-6 sm:size-8" strokeWidth={2.5} />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-h1 font-bold text-navy">{title}</h1>
        {text && <p className="text-body text-text lg:text-body-lg">{text}</p>}
      </div>
    </div>
  );
}

/**
 * Everything on the checkout page for one database answer. Amounts are for
 * display only: the database decides what is charged. Pay Now stays disabled
 * until a payment provider is integrated, whatever the state.
 */
export function CheckoutView({ checkout, methods }: { checkout: Checkout; methods: readonly PaymentMethod[] }) {
  switch (checkout.kind) {
    case "ready":
    case "payments-unavailable":
    case "account-disabled":
    case "maintenance":
      return <Payable checkout={checkout} methods={methods} />;
    case "already-unlocked":
      return (
        <Notice icon={<CircleCheck />} title={t.alreadyTitle} text={t.alreadyText} worker={checkout.worker}>
          <ButtonLink href={ROUTES.accountContacts}>{t.openContacts}</ButtonLink>
        </Notice>
      );
    case "payment-in-progress":
      return (
        <Notice icon={<Clock />} title={t.inProgressTitle} text={t.inProgressText} worker={checkout.worker}>
          <ButtonLink href={ROUTES.checkoutResult(checkout.paymentId)}>{t.checkPayment}</ButtonLink>
        </Notice>
      );
    case "not-available":
      return (
        <Notice icon={<SearchX />} title={t.notAvailableTitle} text={t.notAvailableText}>
          <ButtonLink href={ROUTES.browse}>{t.browse}</ButtonLink>
        </Notice>
      );
    case "error":
      return (
        <div className="flex flex-col gap-6">
          <CheckoutHeading />
          <FormAlert tone="error" title={t.errorTitle}>
            {t.errorText}
          </FormAlert>
        </div>
      );
  }
}

type PayableCheckout = Extract<Checkout, { priceSantim: number }>;

function Payable({ checkout, methods }: { checkout: PayableCheckout; methods: readonly PaymentMethod[] }) {
  const { worker, priceSantim } = checkout;
  // Why nobody, or this account, can pay now; null when it depends on the methods.
  const stopped =
    checkout.kind === "account-disabled"
      ? { tone: "error" as const, title: t.disabledTitle, text: t.disabledText, reason: t.payDisabled }
      : checkout.kind === "maintenance"
        ? { tone: "info" as const, title: t.maintenanceTitle, text: t.maintenanceText, reason: t.payMaintenance }
        : null;
  return (
    <div className="flex flex-col gap-6 lg:gap-7">
      <CheckoutHeading text={checkout.kind === "ready" ? t.intro : t.introUnavailable} />
      <CheckoutSteps current="method" />

      {/* Phones and tablets: worker, methods, order, then the explanations. */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem] xl:grid-rows-[auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <CheckoutWorkerCard worker={worker} priceSantim={priceSantim} />
          {stopped ? (
            <FormAlert tone={stopped.tone} title={stopped.title}>
              {stopped.text}
            </FormAlert>
          ) : (
            <PaymentMethods methods={checkout.kind === "ready" ? methods : []} />
          )}
        </div>
        <div className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <OrderSummary
            worker={worker}
            priceSantim={priceSantim}
            reason={stopped?.reason ?? t.payUnavailable}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <HowPaymentWorks />
          <section
            aria-labelledby="checkout-protected"
            className="flex items-start gap-4 rounded-card bg-green-50 p-4 sm:items-center sm:p-5"
          >
            <ShieldCheck aria-hidden="true" className="size-8 shrink-0 text-green" />
            <div className="flex flex-col gap-0.5">
              <h2 id="checkout-protected" className="text-body font-bold">
                {t.protectedTitle}
              </h2>
              <p className="text-small text-text">{t.protectedText}</p>
            </div>
          </section>
        </div>
      </div>

      <ul
        aria-label={t.factsLabel}
        className={`${PANEL} grid gap-4 p-5 sm:grid-cols-2 2xl:grid-cols-4 2xl:gap-0 2xl:divide-x 2xl:divide-border`}
      >
        {t.facts.map((fact, i) => {
          const Icon = FACT_ICONS[i] ?? CircleCheck;
          return (
            <li key={fact} className="flex items-center gap-3 2xl:justify-center 2xl:px-3">
              <Icon aria-hidden="true" className="size-6 shrink-0 text-green" />
              <span className="text-small font-medium text-navy sm:text-body">{fact}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The methods the database has switched on, or why there are none. */
function PaymentMethods({ methods }: { methods: readonly PaymentMethod[] }) {
  const title = (
    <span className="flex items-center gap-3">
      <CreditCard aria-hidden="true" className="size-7 shrink-0 text-navy" />
      {t.methodTitle}
    </span>
  );

  if (methods.length === 0) {
    return (
      <section aria-labelledby="checkout-method" className="flex flex-col gap-4">
        <h2 id="checkout-method" className="text-h4 font-bold">
          {title}
        </h2>
        <FormAlert tone="info" title={t.unavailableTitle}>
          {t.unavailableText}
        </FormAlert>
      </section>
    );
  }

  return (
    <fieldset className="min-w-0">
      <legend className="mb-4">
        <h2 className="text-h4 font-bold">{title}</h2>
      </legend>
      <div className="flex flex-col gap-2.5">
        {methods.map((m, i) => (
          <label
            key={m.code}
            className="flex min-h-16 cursor-pointer items-center gap-4 rounded-control border border-border bg-surface px-4 py-3 transition-colors hover:border-green has-checked:border-green has-checked:bg-green-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-green sm:px-5"
          >
            <input
              type="radio"
              name="provider"
              value={m.code}
              defaultChecked={i === 0}
              className="size-5 shrink-0 accent-green outline-none"
            />
            <span className="flex min-w-0 flex-col sm:flex-1 sm:flex-row sm:items-center sm:gap-6">
              <span className="text-body font-bold text-navy sm:w-32 sm:shrink-0">{m.name}</span>
              {m.description && <span className="text-small text-text">{m.description}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function OrderSummary({
  worker,
  priceSantim,
  reason,
}: {
  worker: CheckoutWorker;
  priceSantim: number;
  /** Why Pay Now is disabled. */
  reason: string;
}) {
  const price = formatEtb(priceSantim);
  return (
    <section aria-labelledby="checkout-order" className={`${PANEL} flex flex-col gap-5 p-4 sm:p-6`}>
      <h2 id="checkout-order" className="flex items-center gap-3 border-b border-border pb-4 text-h4 font-bold">
        <ReceiptText aria-hidden="true" className="size-7 text-navy" />
        {t.orderTitle}
      </h2>
      <div className="flex items-center gap-4">
        <CheckoutPhoto name={worker.displayName} photo={worker.photo} sizes="96px" className="size-18 sm:size-20" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="font-bold break-words text-navy">{worker.displayName}</p>
          <p className="text-small break-words text-text">{worker.profession}</p>
        </div>
        <p className="text-body font-bold whitespace-nowrap text-navy tabular-nums">{price}</p>
      </div>
      <dl className="flex items-center justify-between gap-4 border-t border-border pt-4">
        <dt className="font-bold text-navy">{t.total}</dt>
        <dd className="text-h3 font-extrabold whitespace-nowrap text-green tabular-nums">{price}</dd>
      </dl>
      <div className="flex flex-col gap-3">
        <Button fullWidth disabled aria-describedby="checkout-pay-note" leadingIcon={<Lock aria-hidden="true" />}>
          {t.pay}
        </Button>
        <p id="checkout-pay-note" className="flex items-start justify-center gap-2 text-small text-text">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-navy" />
          {reason}
        </p>
      </div>
    </section>
  );
}

function HowPaymentWorks() {
  return (
    <section aria-labelledby="checkout-how" className="flex flex-col gap-3">
      <h2 id="checkout-how" className="text-h4 font-bold">
        {t.howTitle}
      </h2>
      <ol className="flex flex-col gap-2.5">
        {t.how.map((step, i) => (
          <li key={step} className="flex items-start gap-3 text-body text-text">
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-caption font-bold text-green-700"
            >
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A state with nothing to pay: what it means and the one thing to do next. */
function Notice({
  icon,
  title,
  text,
  worker,
  children,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  worker?: CheckoutWorker;
  children: ReactNode;
}) {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-green-50 text-green [&_svg]:size-7"
        >
          {icon}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-h2 font-bold text-navy">{title}</h1>
          <p className="text-body text-text">{text}</p>
        </div>
      </div>
      {worker && <CheckoutWorkerCard worker={worker} />}
      <div className="flex flex-col gap-3 sm:flex-row">{children}</div>
    </div>
  );
}

export function CheckoutSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-7 motion-reduce:animate-none">
      <div className="mx-auto h-16 w-full max-w-3xl rounded-card bg-surface-muted" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem] 2xl:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="flex flex-col gap-6">
          <div className="h-44 rounded-card bg-surface-muted" />
          <div className="h-32 rounded-card bg-surface-muted" />
        </div>
        <div className="h-96 rounded-card bg-surface-muted" />
      </div>
    </div>
  );
}
