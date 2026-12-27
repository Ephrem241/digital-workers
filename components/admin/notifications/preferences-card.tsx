import type { ReactNode } from "react";
import { Bell, Mail, ShieldCheck, Smartphone } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { can, type AdminAccess } from "@/lib/admin-access";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

const t = ADMIN_TEXT.notifications.preferences;

/** An overview: the choices themselves are in Settings, Notifications. */
export function PreferencesCard({ access }: { access: Pick<AdminAccess, "permissions"> }) {
  return (
    <Card padding="none" role="region" aria-labelledby="preferences-title" className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Bell aria-hidden="true" className="size-6 shrink-0 text-navy" />
          <div className="min-w-0">
            <h2 id="preferences-title" className="text-body font-bold">{t.title}</h2>
            <p className="text-caption text-text">{t.text}</p>
          </div>
        </div>
        <ButtonLink href={ROUTES.adminSettingsTab("notifications")} variant="outline" size="sm">
          {t.manage}
        </ButtonLink>
      </div>
      <ul className="grid gap-x-6 border-t border-border pt-2 sm:grid-cols-2 xl:grid-cols-1">
        <Channel id="pref-email" icon={<Mail />} label={t.email} note={t.emailNote} on={false} />
        <Channel id="pref-app" icon={<Smartphone />} label={t.inApp} note={t.inAppNote} on />
        {can(access, "roles") && <Channel id="pref-security" icon={<ShieldCheck />} label={t.security} note={t.securityNote} on />}
      </ul>
    </Card>
  );
}

function Channel({ id, icon, label, note, on }: { id: string; icon: ReactNode; label: string; note: string; on: boolean }) {
  return (
    <li className="flex min-h-14 items-center gap-3">
      <span aria-hidden="true" className="shrink-0 text-navy [&_svg]:size-5">{icon}</span>
      <span className="min-w-0 flex-1 text-small">
        <span aria-hidden="true" className="block text-navy">{label}</span>
        <span className="block text-caption text-text">{note}</span>
      </span>
      <Switch id={id} label={label} hideLabel checked={on} disabled />
    </li>
  );
}
