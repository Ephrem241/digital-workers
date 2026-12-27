import Link from "next/link";
import { Search } from "lucide-react";
import { ListError } from "@/components/account/list-states";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { customerDisplayName, type AdminCustomerListItem } from "@/lib/admin-customers";
import { ADMIN_TEXT, SUPPORT_TEXT } from "@/lib/constants";
import { CreateTicketForm } from "./create-form";
import { CustomerAvatar } from "./customer-avatar";

const t = SUPPORT_TEXT.admin.create;
const SHOWN = 5;

/** First find the customer, then write the ticket. The address keeps the choice. */
export function CreateTicketView({
  customer,
  search,
  found,
  path,
}: {
  /** The chosen one; "missing" when there is no such account. */
  customer: Pick<AdminCustomerListItem, "id" | "fullName" | "email"> | "missing" | "error" | null;
  search: string;
  /** undefined before a search, null when it failed. */
  found: { items: readonly AdminCustomerListItem[]; total: number } | null | undefined;
  path: string;
}) {
  if (customer === "error") return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  if (customer && customer !== "missing") {
    const name = customerDisplayName(customer, ADMIN_TEXT.customers.unnamed);
    return (
      <>
        <Card className="flex flex-wrap items-center gap-4">
          <CustomerAvatar name={name} image={null} className="size-12 text-small" />
          <div className="min-w-0 flex-1">
            <h2 className="text-small text-text">{t.customer}</h2>
            <p className="font-bold break-all text-navy">{name}</p>
            {customer.email && customer.email !== name && <p className="text-small break-all text-text">{customer.email}</p>}
          </div>
          <ButtonLink href={path} variant="outline" size="md">
            {t.change}
          </ButtonLink>
        </Card>
        <Card className="flex flex-col gap-5">
          <h2 className="text-h4">{t.details}</h2>
          <CreateTicketForm key={customer.id} customerId={customer.id} />
        </Card>
      </>
    );
  }
  return (
    <Card className="flex flex-col gap-5">
      <h2 className="text-h4">{t.customer}</h2>
      {customer === "missing" && <p className="text-text">{t.missingCustomer}</p>}
      <form method="get" action={path} role="search" aria-label={t.search} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <Input
          id="customer-search" name="q" type="search" label={t.search} placeholder={t.searchPlaceholder} defaultValue={search} maxLength={80}
          required autoComplete="off" icon={<Search />}
        />
        <Button type="submit" variant="navy">
          {t.searchButton}
        </Button>
      </form>
      {found === null && <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />}
      {found && found.items.length === 0 && <p className="text-text">{t.noneFound}</p>}
      {found && found.items.length > 0 && (
        <ul className="flex flex-col divide-y divide-border">
          {found.items.slice(0, SHOWN).map((c) => {
            const name = customerDisplayName(c, ADMIN_TEXT.customers.unnamed);
            return (
              <li key={c.id} className="flex items-center gap-3 py-3">
                <CustomerAvatar name={name} image={null} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-all text-navy">{name}</span>
                  {c.email && c.email !== name && <span className="block text-small break-all text-text">{c.email}</span>}
                </span>
                <Link
                  href={`${path}?customer=${encodeURIComponent(c.id)}`}
                  aria-label={t.chooseOf(name)}
                  className="inline-flex h-11 shrink-0 items-center rounded-full border-[1.5px] border-green px-4 text-small font-semibold text-green hover:bg-green-50 hover:text-green-700"
                >
                  {t.choose}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {found && found.total > SHOWN && <p className="text-small text-text">{t.more}</p>}
    </Card>
  );
}
