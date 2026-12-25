import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

/** A titled card on a record's page. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col gap-4" role="region" aria-labelledby={id}>
      <h2 id={id} className="text-h4">
        {title}
      </h2>
      {children}
    </Card>
  );
}

/** One label and value inside a `<dl>`. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-small text-muted">{label}</dt>
      <dd className="break-words text-text">{children}</dd>
    </div>
  );
}
