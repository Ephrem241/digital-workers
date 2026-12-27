"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Bell } from "lucide-react";
import { useDisclosure } from "@/components/ui/use-disclosure";
import type { BellData, BellItem } from "@/lib/admin-notifications";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { NotificationIcon } from "./notification-icon";

const t = ADMIN_TEXT.notifications.bell;

/** The newest unread notifications, on every admin page. null: they could not be read. */
export function NotificationsBell({ data }: { data: BellData | null }) {
  const { open, setOpen, rootRef, buttonRef } = useDisclosure();
  const id = useId();
  const count = data?.unread ?? 0;
  const items = data?.items ?? [];

  return (
    <div
      ref={rootRef}
      className="sm:relative"
      onBlur={(event) => {
        if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <Arrivals count={count} />
      <button
        ref={buttonRef}
        type="button"
        aria-label={t.button(count)}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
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
        {items.length === 0 ? (
          <p className="px-3 py-6 text-center text-small text-text">{data ? t.empty : t.failed}</p>
        ) : (
          <ul className="max-h-[min(28rem,60dvh)] overflow-y-auto">
            {items.map((n) => (
              <li key={n.id}>
                <Entry item={n} onGo={() => setOpen(false)} />
              </li>
            ))}
          </ul>
        )}
        <Link
          href={ROUTES.adminNotifications}
          onClick={() => setOpen(false)}
          className="mt-1 flex min-h-11 items-center justify-center rounded-control text-small font-semibold text-green hover:bg-surface-muted"
        >
          {t.viewAll}
        </Link>
      </div>
    </div>
  );
}

/** Says how many arrived while the page was open. Reading some says nothing. */
function Arrivals({ count }: { count: number }) {
  const [seen, setSeen] = useState(count);
  const [message, setMessage] = useState("");
  if (count !== seen) {
    setSeen(count);
    setMessage(count > seen ? t.arrived(count - seen) : "");
  }
  // Cleared, so the same words are announced again next time.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <span role="status" className="sr-only">
      {message}
    </span>
  );
}

function Entry({ item: n, onGo }: { item: BellItem; onGo: () => void }) {
  return (
    <Link
      href={ROUTES.adminNotification(n.id)}
      prefetch={false}
      onClick={onGo}
      className="flex items-start gap-3 rounded-control px-3 py-2.5 text-small hover:bg-surface-muted"
    >
      <NotificationIcon size="sm" kind={n.kind} category={n.category} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-navy">{n.title}</span>
        <span className="line-clamp-2 break-words text-text">{n.text}</span>
      </span>
      <time dateTime={n.at} className="shrink-0 text-caption text-text">
        {n.when}
      </time>
    </Link>
  );
}
