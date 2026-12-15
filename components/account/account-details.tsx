import { KeyRound, Pencil, UserRound } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { formatAccountDate } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import type { CurrentUser } from "@/types";
import { SignOutAction } from "./sign-out-action";

/** The customer's own details and account actions (name, email and password, log out). */
export function AccountDetails({ user }: { user: CurrentUser }) {
  const t = ACCOUNT_TEXT;
  const since = user.createdAt ? formatAccountDate(user.createdAt) : "";

  return (
    <Card className="flex flex-col gap-5" role="region" aria-labelledby="details-title">
      <div className="flex items-center gap-3">
        <IconCircle>
          <UserRound />
        </IconCircle>
        <h2 id="details-title" className="text-h4">
          {t.details}
        </h2>
      </div>
      <dl className="flex flex-col gap-3 text-small">
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted">{t.name}</dt>
          <dd className="font-semibold break-words text-navy">{user.fullName || t.notSet}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted">{t.email}</dt>
          <dd className="font-semibold break-all text-navy">{user.email}</dd>
        </div>
        {since && (
          <div className="flex flex-col gap-0.5">
            <dt className="text-muted">{t.memberSince}</dt>
            <dd className="font-semibold text-navy">{since}</dd>
          </div>
        )}
      </dl>
      <div className="flex flex-col gap-3 border-t border-border pt-5">
        <ButtonLink
          href={ROUTES.accountProfile}
          variant="outline"
          size="md"
          fullWidth
          leadingIcon={<Pencil aria-hidden="true" className="size-4" />}
        >
          {t.editName}
        </ButtonLink>
        <ButtonLink
          href={ROUTES.accountSecurity}
          variant="outline"
          size="md"
          fullWidth
          leadingIcon={<KeyRound aria-hidden="true" className="size-4" />}
        >
          {t.security}
        </ButtonLink>
        <SignOutAction label={t.signOut} />
      </div>
    </Card>
  );
}
