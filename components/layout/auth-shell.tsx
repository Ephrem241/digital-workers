import { Suspense, type ReactNode } from "react";
import { SiteHeader } from "@/components/navigation/site-header";
import type { AuthMode } from "@/lib/auth";
import { AuthHero } from "./auth-hero";
import { AuthTrustStrip, AuthTrustStripFallback } from "./auth-trust-strip";
import { SiteFooter } from "./site-footer";

/**
 * Page frame for /login and /signup (spec 0006): the navy hero band with the
 * tabbed auth card (an AuthCard, built by the page inside its own Suspense
 * boundary because it reads `next` from the URL), then the trust strip.
 */
export function AuthShell({ mode, card }: { mode: AuthMode; card: ReactNode }) {
  return (
    <>
      <SiteHeader currentHref="" />
      <main id="main" className="flex-1">
        <AuthHero mode={mode} card={card} />
        <Suspense fallback={<AuthTrustStripFallback />}>
          <AuthTrustStrip />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

/** Placeholder while a form that depends on the URL streams in. */
export function AuthFormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-5 motion-reduce:animate-none">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="h-14 rounded-full bg-surface-muted" />
      ))}
      <div className="h-14 rounded-full bg-surface-muted" />
    </div>
  );
}
