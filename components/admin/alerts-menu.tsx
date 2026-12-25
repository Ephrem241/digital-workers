"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { Bell } from "lucide-react";
import { useDisclosure } from "@/components/ui/use-disclosure";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { markAlertsSeen } from "@/lib/services/admin-settings-actions";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.alerts;

export type AlertItem = {
  id: number;
  title: string;
  subject: string;
  href: string | null;
  at: string;
  when: string;
  isNew: boolean;
  icon: ReactNode;
};

/** The bell. Opening it marks everything it shows as seen. */
export function AlertsMenu({ items, unread }: { items: readonly AlertItem[] | null; unread: number }) {
  const { open, setOpen, rootRef, buttonRef } = useDisclosure();
  const id = useId();
  const newest = items?.[0]?.at ?? "";
  const [seenUpTo, setSeenUpTo] = useState("");
  const count = seenUpTo === newest ? 0 : unread;

  function toggle() {
    setOpen(!open);
    if (!open && count > 0) {
      setSeenUpTo(newest);
      // Nothing to tell the admin if this fails: the alerts just stay new.
      markAlertsSeen(newest).catch(() => {});
    }
  }

  return (
    <div
      ref={rootRef}
      className="sm:relative"
      onBlur={(event) => {
        if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={t.button(count)}
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        className="relative inline-flex size-11 items-center justify-center rounded-full text-navy transition-colors hover:bg-surface-muted"
      >
        <Bell aria-hidden="true" className="size-6" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-error px-1 text-caption leading-none font-bold text-white"
          >
            {count >= 100 ? t.more : count}
          </span>
        )}
      </button>
      <div
        id={id}
        role="region"
        aria-label={t.title}
        hidden={!open}
        className="absolute top-full right-0 z-30 mt-2 w-96 rounded-card bg-surface p-2 shadow-card-hover ring-1 ring-border max-sm:inset-x-4 max-sm:top-16 max-sm:w-auto"
      >
        <p className="px-3 pt-2 pb-1 text-body font-bold text-navy">{t.title}</p>
        {items === null || items.length === 0 ? (
          <p className="px-3 py-6 text-center text-small text-text">{items === null ? t.failed : t.empty}</p>
        ) : (
          <ul className="max-h-[min(28rem,60dvh)] overflow-y-auto">
            {items.map((a) => (
              <li key={a.id}>
                <Entry item={a} onGo={() => setOpen(false)} />
              </li>
            ))}
          </ul>
        )}
        <Link
          href={ROUTES.adminSettingsTab("notifications")}
          onClick={() => setOpen(false)}
          className="mt-1 flex min-h-11 items-center justify-center rounded-control text-small font-semibold text-green hover:bg-surface-muted"
        >
          {t.settings}
        </Link>
      </div>
    </div>
  );
}

function Entry({ item: a, onGo }: { item: AlertItem; onGo: () => void }) {
  const look = cn("flex items-start gap-3 rounded-control px-3 py-2.5 text-small", a.isNew && "bg-green-50");
  const content = (
    <>
      {a.icon}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-navy">
          {a.title}
          {a.isNew && <span className="ml-2 text-caption text-green-700">{t.isNew}</span>}
        </span>
        <span className="line-clamp-2 break-words text-text">{a.subject}</span>
      </span>
      <time dateTime={a.at} className="shrink-0 text-caption text-text">
        {a.when}
      </time>
    </>
  );
  return a.href ? (
    <Link href={a.href} onClick={onGo} className={cn(look, "hover:bg-surface-muted")}>
      {content}
    </Link>
  ) : (
    <div className={look}>{content}</div>
  );
}
