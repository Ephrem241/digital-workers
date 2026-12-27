import type { ReactNode } from "react";
import { Headset } from "lucide-react";
import { formatDateTime } from "@/lib/admin-dashboard";
import { SUPPORT_TEXT } from "@/lib/constants";
import type { TicketMessage } from "@/lib/support";
import { cn } from "@/lib/utils";
import { Arrivals } from "./arrivals";
import { FileLinks, FileList } from "./file-links";

const t = SUPPORT_TEXT.conversation;

/**
 * The messages, oldest first: the customer on the left, support on the right.
 * It never holds a note. Text is shown as it was typed, never as HTML.
 */
export function Conversation({
  messages,
  total,
  viewer,
  customerName = "",
  seenId = null,
  headingLevel: Heading = "h2",
}: {
  messages: readonly TicketMessage[];
  /** All messages of the ticket; the oldest of a very long one are left out. */
  total: number;
  viewer: "customer" | "admin";
  /** For admins. */
  customerName?: string;
  /** Our newest reply that the customer has read. */
  seenId?: number | null;
  headingLevel?: "h2" | "h3";
}) {
  const images = messages.flatMap((m) => m.files).filter((f) => f.type !== "application/pdf");
  const hidden = total - messages.length;
  return (
    <section aria-labelledby="conversation-title" className="flex flex-col gap-3">
      <Heading id="conversation-title" className="text-body font-bold text-navy">
        {t.title}
      </Heading>
      {/* Only what the other side wrote is announced. */}
      <Arrivals newest={messages.findLast((m) => (m.side === "customer") !== (viewer === "customer"))?.id ?? 0} ids={messages.map((m) => m.id)} />
      {hidden > 0 && <p className="text-small text-text">{t.earlier(hidden)}</p>}
      <FileLinks imageIds={images.map((f) => f.id)}>
        <ol className="flex flex-col gap-4">
          {messages.map((m) => {
            const support = m.side === "support";
            const name = support
              ? viewer === "admin"
                ? (m.author ?? SUPPORT_TEXT.admin.detail.unnamedAdmin)
                : SUPPORT_TEXT.team
              : viewer === "customer"
                ? t.you
                : customerName || t.customer;
            return (
              <li key={m.id} className={cn("flex max-w-[92%] min-w-0 flex-col gap-1.5", support ? "items-end self-end" : "items-start self-start")}>
                <Meta icon={support && viewer === "customer" && <Headset aria-hidden="true" className="size-4 text-green" />}>
                  <span className="font-semibold break-words text-navy">{name}</span>
                  <time dateTime={m.createdAt} className="whitespace-nowrap">
                    {formatDateTime(m.createdAt)}
                  </time>
                </Meta>
                <div
                  className={cn(
                    "flex w-full min-w-0 flex-col gap-3 rounded-control border px-4 py-3 text-small text-text",
                    support ? "border-green-100 bg-green-50" : "border-navy-100 bg-info-50",
                  )}
                >
                  <p className="break-words whitespace-pre-wrap">{m.body}</p>
                  <FileList files={m.files} />
                </div>
                {m.id === seenId && <span className="text-caption text-text">{SUPPORT_TEXT.admin.detail.seen}</span>}
              </li>
            );
          })}
        </ol>
      </FileLinks>
    </section>
  );
}

function Meta({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-text">
      {icon}
      {children}
    </p>
  );
}
