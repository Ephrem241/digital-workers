import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

export function BackToWorkers() {
  return (
    <Link
      href={ROUTES.adminWorkers}
      className="inline-flex min-h-11 items-center gap-1.5 self-start text-small font-semibold text-navy underline-offset-4 hover:underline"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {ADMIN_TEXT.workers.back}
    </Link>
  );
}
