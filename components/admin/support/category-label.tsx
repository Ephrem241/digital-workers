import type { ReactNode } from "react";
import { CircleUserRound, CreditCard, LockKeyholeOpen, MessageCircleQuestion, RotateCcw, UserRoundX, Wrench } from "lucide-react";
import { SUPPORT_TEXT } from "@/lib/constants";
import type { TicketCategory } from "@/lib/support";
import { cn } from "@/lib/utils";

const ICONS: Record<TicketCategory, ReactNode> = {
  payment: <CreditCard />,
  contact_unlock: <LockKeyholeOpen />,
  refund: <RotateCcw />,
  worker_complaint: <UserRoundX />,
  account: <CircleUserRound />,
  technical: <Wrench />,
  general: <MessageCircleQuestion />,
};

export function CategoryLabel({ category, short = false, iconClass }: { category: TicketCategory; short?: boolean; iconClass?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-navy">
      <span aria-hidden="true" className={cn("shrink-0 [&_svg]:size-4", iconClass)}>
        {ICONS[category]}
      </span>
      {(short ? SUPPORT_TEXT.categoriesShort : SUPPORT_TEXT.categories)[category]}
    </span>
  );
}
