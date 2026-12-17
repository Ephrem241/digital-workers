import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { PaymentResultView } from "@/components/checkout/payment-result-view";
import { paymentResult } from "@/lib/checkout";
import { CHECKOUT_TEXT, ROUTES } from "@/lib/constants";
import { getMyPurchase } from "@/lib/services/account";
import { getContactAccess } from "@/lib/services/contacts";

const t = CHECKOUT_TEXT.result;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };

/**
 * What happened to one payment (spec 0009). The state comes from the stored
 * payment, never from the URL or the provider's redirect.
 */
export default function PaymentResultPage({ params }: PageProps<"/account/checkout/result/[paymentId]">) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" aria-label={t.loading}>
          <ListSkeleton rows={3} />
        </div>
      }
    >
      {params.then(({ paymentId }) => (
        <PaymentResultContent paymentId={paymentId} />
      ))}
    </Suspense>
  );
}

async function PaymentResultContent({ paymentId }: { paymentId: string }) {
  const result = await getMyPurchase(paymentId);
  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.checkoutResult(paymentId)));
  // Unknown and someone else's payment look the same.
  if (result.kind === "not-found") notFound();
  if (result.kind === "error") return <ListError />;

  const { purchase } = result;
  const contact =
    paymentResult(purchase) === "paid" && purchase.worker
      ? await getContactAccess({ id: purchase.worker.id, isDemo: false })
      : null;
  return <PaymentResultView purchase={purchase} contact={contact} />;
}
