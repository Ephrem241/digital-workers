import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1.5 self-start text-small font-semibold text-navy underline-offset-4 hover:underline"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {label}
    </Link>
  );
}

export function BackToWorkers() {
  return <BackLink href={ROUTES.adminWorkers} label={ADMIN_TEXT.workers.back} />;
}

export function BackToCustomers() {
  return <BackLink href={ROUTES.adminCustomers} label={ADMIN_TEXT.customers.back} />;
}

export function BackToPayments() {
  return <BackLink href={ROUTES.adminPayments} label={ADMIN_TEXT.payments.back} />;
}
