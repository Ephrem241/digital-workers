import Link from "next/link";
import { BadgeCheck, CalendarDays, EyeOff, Info, Phone } from "lucide-react";
import { formatAccountDate, type UnlockedContact } from "@/lib/account";
import { formatPhone, telHref } from "@/lib/contact-unlock";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { ContactRowMenu } from "./contact-row-menu";
import { CopyButton } from "./copy-button";
import { WorkerAvatar } from "./worker-avatar";

/**
 * Contacts the customer bought, with Call and Copy. The rows come straight
 * from the database for this customer (never cached), so a number appears
 * here only if the customer paid for it.
 */
export function UnlockedContactList({
  contacts,
  showNumber = false,
}: {
  contacts: readonly UnlockedContact[];
  /** Also print the number (the full contacts page); the overview shows only the buttons. */
  showNumber?: boolean;
}) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {contacts.map((c) => (
        <li key={c.workerId}>
          <ContactRow contact={c} showNumber={showNumber} />
        </li>
      ))}
    </ul>
  );
}

function ContactRow({ contact: c, showNumber }: { contact: UnlockedContact; showNumber: boolean }) {
  const t = ACCOUNT_TEXT.contacts;
  const a = ACCOUNT_TEXT.contactActions;
  const display = c.phoneE164 ? formatPhone(c.phoneE164) : null;
  const href = c.phoneE164 ? telHref(c.phoneE164) : null;
  const date = formatAccountDate(c.unlockedAt);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5">
      <WorkerAvatar name={c.displayName} photo={c.photo} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex items-center gap-1.5 font-bold break-words text-navy">
          {c.isListed ? (
            <Link href={ROUTES.worker(c.workerId)} className="underline-offset-4 hover:underline">
              {c.displayName}
            </Link>
          ) : (
            c.displayName
          )}
          {c.verified && (
            <BadgeCheck aria-hidden="false" role="img" aria-label={a.verified} className="size-4.5 shrink-0 text-green" />
          )}
        </p>
        <p className="text-small text-muted">
          {c.profession} • {c.location}
        </p>
        {showNumber && display && (
          <p className="text-body font-bold text-navy tabular-nums">
            <span className="sr-only">{t.phoneLabel}: </span>
            {display}
          </p>
        )}
        {!c.isListed && (
          <p className="flex items-start gap-1.5 text-small text-muted">
            <EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {t.hiddenProfile}
          </p>
        )}
      </div>

      <div className="flex w-full flex-wrap items-center gap-2 pl-18 sm:w-auto sm:pl-0 md:gap-3">
        {date && (
          <span className="inline-flex items-center gap-1.5 text-small text-muted">
            <CalendarDays aria-hidden="true" className="size-4" />
            <span className="sr-only">{t.unlockedOn("")}</span>
            {date}
          </span>
        )}
        {display && href ? (
          <>
            <a
              href={href}
              aria-label={a.callLabel(c.displayName, display)}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-full border border-green px-3.5 text-small font-semibold text-green-700 transition-colors before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:bg-green-50"
            >
              <Phone aria-hidden="true" className="size-4" />
              {a.call}
            </a>
            <CopyButton
              value={display}
              label={a.copy}
              ariaLabel={a.copyLabel(c.displayName)}
              copiedText={a.copied}
              failedText={a.copyFailed}
            />
          </>
        ) : (
          <p className="flex max-w-xs items-start gap-1.5 text-small text-navy">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {t.phoneMissing}
          </p>
        )}
        {c.isListed && <ContactRowMenu name={c.displayName} profileHref={ROUTES.worker(c.workerId)} />}
      </div>
    </div>
  );
}
