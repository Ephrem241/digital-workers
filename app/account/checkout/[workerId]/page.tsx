import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { CheckoutHeading, CheckoutSkeleton, CheckoutView } from "@/components/checkout/checkout-view";
import { CHECKOUT_TEXT, ROUTES } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { getCheckout, listPaymentMethods } from "@/lib/services/checkout";

const t = CHECKOUT_TEXT;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };

/**
 * Checkout for one worker's contact (spec 0009). The price, access and
 * payment methods are read live for this customer and never cached.
 */
export default function CheckoutPage({ params }: PageProps<"/account/checkout/[workerId]">) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label={t.loading} className="flex flex-col gap-7">
          <CheckoutHeading />
          <CheckoutSkeleton />
        </div>
      }
    >
      {params.then(({ workerId }) => (
        <CheckoutContent workerId={workerId} />
      ))}
    </Suspense>
  );
}

async function CheckoutContent({ workerId }: { workerId: string }) {
  // Demo workers have no UUID and are not in the database.
  if (!isWorkerUuid(workerId)) notFound();

  const checkout = await getCheckout(workerId);
  // Signed out: log in, then come back to the same worker.
  if (checkout.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.workerContact(workerId)));
  const methods = checkout.kind === "ready" ? await listPaymentMethods() : [];

  return (
    <div className="flex flex-col gap-4">
      {checkout.kind !== "not-available" && (
        <Link
          href={ROUTES.workerContact(workerId)}
          className="relative inline-flex items-center gap-2 self-start text-small font-semibold text-green-700 before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:underline"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.backToProfile}
        </Link>
      )}
      <CheckoutView checkout={checkout} methods={methods} />
    </div>
  );
}
