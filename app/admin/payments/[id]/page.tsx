import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { BackToPayments } from "@/components/admin/back-link";
import { PaymentDetail } from "@/components/admin/payments/payment-detail";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { getAdminPayment, getPaymentHistory, requireAdmin } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.payments.detailTitle };

type Props = { params: Promise<{ id: string }> };

export default function AdminPaymentPage({ params }: Props) {
  return (
    <>
      <BackToPayments />
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={3} /></div>}>
        {params.then(({ id }) => (
          <PaymentContent id={id} />
        ))}
      </Suspense>
    </>
  );
}

async function PaymentContent({ id }: { id: string }) {
  // Payment ids are UUIDs, like worker ids.
  if (!isWorkerUuid(id)) notFound();

  const [{ access }, payment, history] = await Promise.all([
    requireAdmin(ROUTES.adminPayment(id), "finance"),
    getAdminPayment(id),
    getPaymentHistory(id),
  ]);
  if (payment === null) notFound();
  if (payment === "error") return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  return <PaymentDetail payment={payment} history={history} access={access} />;
}
