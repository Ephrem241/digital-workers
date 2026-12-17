import { Heart, History, LayoutGrid, Lock, Settings, UserRound } from "lucide-react";
import type { ShellNavItem } from "@/components/shell/shell-nav";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";

const t = ACCOUNT_TEXT.nav;

/** The account sections, in the sidebar and the drawer. */
export const ACCOUNT_NAV_ITEMS: readonly ShellNavItem[] = [
  { href: ROUTES.account, label: t.dashboard, icon: <LayoutGrid />, exact: true },
  { href: ROUTES.accountFavorites, label: t.favorites, icon: <Heart /> },
  { href: ROUTES.accountContacts, label: t.contacts, icon: <Lock /> },
  { href: ROUTES.accountPurchases, label: t.purchases, icon: <History /> },
  { href: ROUTES.accountProfile, label: t.profile, icon: <UserRound /> },
  { href: ROUTES.accountSecurity, label: t.settings, icon: <Settings /> },
];
