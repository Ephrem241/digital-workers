import type { Metadata } from "next";
import { Suspense } from "react";
import { LockKeyhole } from "lucide-react";
import { ListSkeleton } from "@/components/account/list-states";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.noAccess.title };

/** Where requireAdmin sends an admin whose role lacks the permission. */
export default function AdminNoAccessPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={1} />}>
      <NoAccess />
    </Suspense>
  );
}

async function NoAccess() {
  await requireAdmin(ROUTES.admin, null);
  const t = ADMIN_TEXT.noAccess;
  return (
    <Card className="flex flex-col items-start gap-4">
      <IconCircle tone="navy">
        <LockKeyhole />
      </IconCircle>
      <div className="flex flex-col gap-1">
        <h1 className="text-h3">{t.title}</h1>
        <p className="text-text">{t.text}</p>
      </div>
      <ButtonLink href={ROUTES.admin} size="md">
        {t.back}
      </ButtonLink>
    </Card>
  );
}
