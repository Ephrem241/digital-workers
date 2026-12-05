import Link from "next/link";
import { Briefcase, EyeOff, Info, MapPin, Phone } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { formatAccountDate, type UnlockedContact } from "@/lib/account";
import { formatPhone, telHref } from "@/lib/contact-unlock";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";

/**
 * Contacts the customer bought, with phone numbers. The rows come straight
 * from the database for this customer (never cached), so a number appears
 * here only if the customer paid for it.
 */
export function UnlockedContactList({ contacts }: { contacts: readonly UnlockedContact[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {contacts.map((c) => (
        <li key={c.workerId}>
          <UnlockedContactCard contact={c} />
        </li>
      ))}
    </ul>
  );
}

function UnlockedContactCard({ contact: c }: { contact: UnlockedContact }) {
  const t = ACCOUNT_TEXT.contacts;
  const href = c.phoneE164 ? telHref(c.phoneE164) : null;
  const display = c.phoneE164 ? formatPhone(c.phoneE164) : null;
  const date = formatAccountDate(c.unlockedAt);

  return (
    <Card padding="md" className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="text-h4 break-words">
          {c.isListed ? (
            <Link
              href={ROUTES.worker(c.workerId)}
              className="rounded-sm text-navy underline-offset-4 hover:underline"
            >
              {c.displayName}
            </Link>
          ) : (
            c.displayName
          )}
        </h3>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Briefcase aria-hidden="true" className="size-4" />
            {c.profession}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden="true" className="size-4" />
            {c.location}
          </span>
          {date && <span>{t.unlockedOn(date)}</span>}
        </p>
        {!c.isListed && (
          <p className="flex items-start gap-1.5 text-small text-muted">
            <EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {t.hiddenProfile}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-2 md:items-end">
        {display ? (
          <>
            <p className="flex items-center gap-2 text-small text-muted">
              <Phone aria-hidden="true" className="size-4 text-navy" />
              <span>{t.phoneLabel}</span>
              <span className="text-body font-bold text-navy tabular-nums">{display}</span>
            </p>
            {href && (
              <a href={href} className={buttonClasses({ size: "md", className: "w-full md:w-auto" })}>
                <Phone aria-hidden="true" className="size-4" />
                {t.call(display)}
              </a>
            )}
          </>
        ) : (
          <p className="flex max-w-xs items-start gap-1.5 text-small text-navy">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {t.phoneMissing}
          </p>
        )}
      </div>
    </Card>
  );
}
