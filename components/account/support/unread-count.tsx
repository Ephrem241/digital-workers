import { SUPPORT_TEXT } from "@/lib/constants";
import { countUnreadTickets } from "@/lib/services/support";

/** How many tickets have a new reply, in the account menu. Streams in. */
export async function UnreadCount() {
  const n = await countUnreadTickets();
  if (n === 0) return null;
  return (
    <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-error px-1.5 text-caption font-bold text-white">
      <span aria-hidden="true">{n > 99 ? "99+" : n}</span>
      <span className="sr-only">{SUPPORT_TEXT.customer.unreadNav(n)}</span>
    </span>
  );
}
