import { Heart, History, Lock } from "lucide-react";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { listMyContacts, listMyPurchases, listMySavedWorkers } from "@/lib/services/account";
import { DashboardSection, SectionEmpty } from "./dashboard-section";
import { FavoriteCard } from "./favorite-card";
import { ListError } from "./list-states";
import { RecentPurchaseTable } from "./recent-purchase-table";
import { UnlockedContactList } from "./unlocked-contact-list";

/*
 * The overview's three previews. Each reads live, per customer data (never
 * cached) and sits in its own <Suspense> on the page, so one slow or failed
 * read never blocks the others. A signed-out reader gets the empty shell:
 * the page's own check redirects to log in.
 */

const o = ACCOUNT_TEXT.overview;

export const CONTACTS_SECTION = { id: "dash-contacts", title: o.contactsTitle, href: ROUTES.accountContacts, icon: <Lock /> };
export const FAVORITES_SECTION = { id: "dash-favorites", title: o.favoritesTitle, href: ROUTES.accountFavorites, icon: <Heart className="fill-current" /> };
export const PURCHASES_SECTION = {
  id: "dash-purchases",
  title: o.purchasesTitle,
  href: ROUTES.accountPurchases,
  icon: <History />,
  linkLabel: o.viewAllHistory,
};

export async function ContactsPreview() {
  const result = await listMyContacts(1, 3);
  const t = ACCOUNT_TEXT.contacts;
  return (
    <DashboardSection {...CONTACTS_SECTION}>
      {result.kind === "ok" && result.page.total > 0 ? (
        <UnlockedContactList contacts={result.page.items} />
      ) : result.kind === "rate-limited" ? (
        <ListError title={t.rateLimitedTitle} text={t.rateLimitedText} />
      ) : result.kind === "error" ? (
        <ListError />
      ) : (
        <SectionEmpty icon={<Lock />} title={t.emptyTitle} text={t.emptyText} />
      )}
    </DashboardSection>
  );
}

export async function FavoritesPreview() {
  const result = await listMySavedWorkers(1, 3);
  const t = ACCOUNT_TEXT.favorites;
  return (
    <DashboardSection {...FAVORITES_SECTION}>
      {result.kind === "ok" && result.page.total > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-3">
          {result.page.items.map((w) => (
            <li key={w.workerId} className="grid">
              <FavoriteCard worker={w} />
            </li>
          ))}
        </ul>
      ) : result.kind === "error" || result.kind === "rate-limited" ? (
        <ListError />
      ) : (
        <SectionEmpty icon={<Heart />} title={t.emptyTitle} text={t.emptyText} />
      )}
    </DashboardSection>
  );
}

export async function PurchasesPreview() {
  const result = await listMyPurchases(1, 5);
  const t = ACCOUNT_TEXT.purchases;
  return (
    <DashboardSection {...PURCHASES_SECTION}>
      {result.kind === "ok" && result.page.total > 0 ? (
        <RecentPurchaseTable purchases={result.page.items} />
      ) : result.kind === "error" || result.kind === "rate-limited" ? (
        <ListError />
      ) : (
        <SectionEmpty icon={<History />} title={t.emptyTitle} text={t.emptyText} />
      )}
    </DashboardSection>
  );
}
