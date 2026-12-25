import Link from "next/link";

export type TimelineItem = {
  key: string;
  title: string;
  text?: string | null;
  /** ISO time, and the same time as people read it. */
  at: string;
  time: string;
  href?: string | null;
  /** Something that went wrong. The title must say so too. */
  bad?: boolean;
};

/** Events in order, on a line. */
export function Timeline({ items }: { items: readonly TimelineItem[] }) {
  return (
    <ol className="flex flex-col">
      {items.map((x) => (
        <li key={x.key} className="relative flex flex-col gap-0.5 border-l-2 border-border pb-5 pl-5 last:border-transparent last:pb-0">
          <span
            aria-hidden="true"
            className={`absolute top-1.5 -left-[7px] size-3 rounded-full ring-2 ring-surface ${x.bad ? "bg-error" : "bg-green"}`}
          />
          {x.href ? (
            <Link
              href={x.href}
              className="relative self-start font-semibold text-navy underline-offset-4 before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 hover:underline"
            >
              {x.title}
            </Link>
          ) : (
            <span className="font-semibold text-navy">{x.title}</span>
          )}
          {x.text && <span className="text-small break-words text-text">{x.text}</span>}
          <time dateTime={x.at} className="text-small text-muted">
            {x.time}
          </time>
        </li>
      ))}
    </ol>
  );
}
