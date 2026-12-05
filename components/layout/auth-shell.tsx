import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { SiteHeader } from "@/components/navigation/site-header";
import { SiteFooter } from "./site-footer";

/** Page frame for log in, sign up and password pages: one centred card. */
export function AuthShell({
  heading,
  text,
  children,
}: {
  heading: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader currentHref="" />
      <main id="main" className="flex-1 py-10 sm:py-16">
        <Container>
          <div className="mx-auto flex w-full max-w-md flex-col gap-6">
            <Card elevated className="flex flex-col gap-6 sm:p-8">
              <div className="flex flex-col gap-2">
                <h1 className="text-h3">{heading}</h1>
                <p className="text-muted">{text}</p>
              </div>
              {children}
            </Card>
          </div>
        </Container>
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
        <div key={i} className="flex flex-col gap-1.5">
          <div className="h-4 w-28 rounded bg-surface-muted" />
          <div className="h-12 rounded-control bg-surface-muted" />
        </div>
      ))}
      <div className="h-12 rounded-control bg-surface-muted" />
    </div>
  );
}
