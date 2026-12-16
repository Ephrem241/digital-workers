import { ArrowLeft, SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { IconCircle } from "@/components/ui/icon-circle";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";

/** Unknown payment, or one that belongs to someone else: the same answer. */
export default function PurchaseNotFound() {
  const t = ACCOUNT_TEXT.purchaseDetail;
  return (
    <div className="flex max-w-xl flex-col items-start gap-5 py-10">
      <IconCircle tone="navy" size="lg">
        <SearchX />
      </IconCircle>
      <h1 className="text-h2 text-navy">{t.notFoundTitle}</h1>
      <p className="text-body text-text">{t.notFoundText}</p>
      <ButtonLink
        href={ROUTES.accountPurchases}
        variant="outline"
        leadingIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
      >
        {t.back}
      </ButtonLink>
    </div>
  );
}
