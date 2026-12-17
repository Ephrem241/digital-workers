import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import { CopyButton } from "@/components/account/copy-button";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { AccountPageHeading } from "@/components/account/page-heading";
import { PurchaseStatusBadge } from "@/components/account/purchase-history";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatAccountDate } from "@/lib/account";
import { ACCOUNT_TEXT, CHECKOUT_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { getMyPurchase } from "@/lib/services/account";

export const metadata: Metadata = { title: ACCOUNT_TEXT.purchaseDetail.title, robots: { index: false } };

export default function PurchaseDetailPage({ params }: PageProps<"/account/purchases/[id]">) {
  const t = ACCOUNT_TEXT.purchaseDetail;
  return (
    <>
      <Link
        href={ROUTES.accountPurchases}
        className="relative mb-4 inline-flex items-center gap-2 text-small font-semibold text-green-700 before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t.back}
      </Link>
      <AccountPageHeading title={t.title} />
      <Suspense
        fallback={
          <div aria-busy="true" aria-label={t.title}>
            <ListSkeleton rows={1} />
          </div>
        }
      >
        {params.then(({ id }) => (
          <PurchaseContent id={id} />
        ))}
      </Suspense>
    </>
  );
}

async function PurchaseContent({ id }: { id: string }) {
  const result = await getMyPurchase(id);
  if (result.kind === "signed-out") redirect(ROUTES.loginThen(ROUTES.accountPurchase(id)));
  // Unknown and someone else's payment look the same.
  if (result.kind === "not-found") notFound();
  if (result.kind === "error") return <ListError />;

  const p = result.purchase;
  const t = ACCOUNT_TEXT.purchaseDetail;
  const name = p.worker?.displayName ?? ACCOUNT_TEXT.purchases.removedWorker;

  return (
    <Card className="flex max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-4">
        <WorkerAvatar name={name} photo={p.worker?.photo ?? null} />
        <div className="flex min-w-0 flex-col">
          <p className="text-h4 font-bold break-words text-navy">
            {p.worker?.isListed ? (
              <Link href={ROUTES.worker(p.worker.id)} className="underline-offset-4 hover:underline">
                {name}
              </Link>
            ) : (
              name
            )}
          </p>
          {p.worker?.profession && <p className="text-small text-muted">{p.worker.profession}</p>}
        </div>
      </div>

      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <Field label={t.date}>{formatAccountDate(p.createdAt)}</Field>
        <Field label={t.amount}>
          <span className="font-bold tabular-nums">{formatEtb(p.amountSantim)}</span>
        </Field>
        <Field label={t.status}>
          <PurchaseStatusBadge status={p.status} />
        </Field>
        <Field label={t.reference}>
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-small break-all">{p.reference}</span>
            <CopyButton
              value={p.reference}
              label={ACCOUNT_TEXT.contactActions.copy}
              ariaLabel={t.copyReference}
              copiedText={t.copied}
              failedText={ACCOUNT_TEXT.contactActions.copyFailed}
            />
          </span>
          <span className="mt-1 block text-caption text-muted">{t.referenceHint}</span>
        </Field>
      </dl>

      {p.hasContact ? (
        <ButtonLink
          href={ROUTES.accountContacts}
          variant="outline"
          size="md"
          className="self-start"
          trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
        >
          {t.openContact}
        </ButtonLink>
      ) : (
        <p className="flex items-start gap-2 text-small text-text">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-navy" />
          {p.needsReview ? CHECKOUT_TEXT.result.states.review.text : t.noAccess}
        </p>
      )}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-small font-semibold text-muted">{label}</dt>
      <dd className="text-body text-navy">{children}</dd>
    </div>
  );
}
