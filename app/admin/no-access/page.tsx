import type { Metadata } from "next";
import { Suspense } from "react";
import { LockKeyhole } from "lucide-react";
import { ListSkeleton } from "@/components/account/list-states";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAnyAdmin } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.noAccess.title };

/** Where requireAdmin sends an admin whose role lacks the permission, or whose access is blocked. */
export default function AdminNoAccessPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={1} />}>
      <NoAccess />
    </Suspense>
  );
}

async function NoAccess() {
  const { blocked } = await requireAnyAdmin(ROUTES.admin);
  const t = ADMIN_TEXT.noAccess;
  const { title, text } = blocked ? t.blocked[blocked] : t;
  return (
    <Card className="flex flex-col items-start gap-4">
      <IconCircle tone="navy">
        <LockKeyhole />
      </IconCircle>
      <div className="flex flex-col gap-1">
        <h1 className="text-h3">{title}</h1>
        <p className="text-text">{text}</p>
      </div>
      <ButtonLink
        href={!blocked ? ROUTES.admin : blocked === "needs_two_factor" ? ROUTES.accountSecurity : ROUTES.home}
        size="md"
      >
        {blocked ? t.blocked[blocked].action : t.back}
      </ButtonLink>
    </Card>
  );
}
