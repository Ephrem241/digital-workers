import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CirclePlus, LogIn, User } from "lucide-react";
import { authPageHref, type AuthMode } from "@/lib/auth";
import { AUTH_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The white sign in / create account card (spec 0006). The tabs are links to
 * /login and /signup (each keeps a safe `next`), so every form keeps its own
 * URL and Clerk's sub steps work unchanged.
 */
export function AuthCard({
  mode,
  next,
  children,
}: {
  mode: AuthMode;
  /** Untrusted `next` from the URL; made safe by authPageHref. */
  next?: unknown;
  children: ReactNode;
}) {
  const t = AUTH_TEXT[mode];
  const other: AuthMode = mode === "login" ? "signup" : "login";
  return (
    <div className="overflow-hidden rounded-card bg-surface shadow-card">
      <nav aria-label={AUTH_TEXT.tabsLabel} className="grid grid-cols-2 bg-surface-muted">
        <AuthTab mode="login" current={mode === "login"} href={authPageHref("login", next)} />
        <AuthTab mode="signup" current={mode === "signup"} href={authPageHref("signup", next)} />
      </nav>

      <div className="flex flex-col gap-6 p-6 sm:p-10">
        <div className="flex flex-col gap-2">
          <h2 className="text-h1 font-bold text-navy">{t.heading}</h2>
          <p className="text-body text-text">{t.text}</p>
        </div>

        {children}

        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-body text-text">
          {t.switchPrompt}
          <Link
            href={authPageHref(other, next)}
            className="relative inline-flex items-center gap-1.5 font-bold text-green underline underline-offset-4 hover:text-green-hover before:absolute before:-inset-x-1 before:-inset-y-3 before:content-['']"
          >
            {t.switchLink}
            <ArrowRight aria-hidden="true" className="size-icon-md" />
          </Link>
        </p>
      </div>
    </div>
  );
}

function AuthTab({ mode, current, href }: { mode: AuthMode; current: boolean; href: string }) {
  const Icon = mode === "login" ? (current ? User : LogIn) : current ? User : CirclePlus;
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "relative flex min-h-14 items-center justify-center gap-2 px-2 text-small whitespace-nowrap sm:min-h-16 sm:gap-2.5 sm:px-3 sm:text-h4",
        "transition-colors focus-visible:-outline-offset-4",
        current
          ? "rounded-t-card bg-surface font-bold text-navy after:absolute after:inset-x-4 after:bottom-0 after:h-[3px] after:rounded-full after:bg-green"
          : "font-medium text-text hover:bg-border/60 hover:text-navy",
      )}
    >
      <Icon aria-hidden="true" className={cn("size-icon-md shrink-0 sm:size-icon-lg", current ? "text-navy" : "text-muted")} />
      {AUTH_TEXT[mode].tab}
    </Link>
  );
}
