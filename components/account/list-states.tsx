import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";

/** Shown when a dashboard list has no rows yet. */
export function EmptyList({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <Card className="flex flex-col items-start gap-4">
      <IconCircle tone="navy">{icon}</IconCircle>
      <div className="flex flex-col gap-1">
        <p className="text-h4 text-navy">{title}</p>
        <p className="text-muted">{text}</p>
      </div>
      <ButtonLink
        href={ROUTES.browse}
        variant="outline"
        size="md"
        trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
      >
        {ACCOUNT_TEXT.browse}
      </ButtonLink>
    </Card>
  );
}

/** The list could not be loaded. Never shows database details. */
export function ListError({ title, text }: { title?: string; text?: string }) {
  return (
    <FormAlert tone="error" title={title ?? ACCOUNT_TEXT.listError.title}>
      {text ?? ACCOUNT_TEXT.listError.text}
    </FormAlert>
  );
}

/** Placeholder rows while a list streams in. */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-4 motion-reduce:animate-none">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-28 rounded-card bg-surface-muted" />
      ))}
    </div>
  );
}
