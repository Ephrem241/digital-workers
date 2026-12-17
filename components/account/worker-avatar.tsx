import Image from "next/image";
import { initials } from "@/lib/worker-profile";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: { box: "size-8 text-caption", px: 32 },
  /** Admin dashboard lists. */
  ml: { box: "size-11 text-small", px: 44 },
  md: { box: "size-14 text-small", px: 56 },
  /** Comparison table: 56 px on phones, 72 px from md up. */
  lg: { box: "size-14 text-small md:size-18 md:text-body", px: 72 },
} as const;

/**
 * A worker's round photo (an R2 key through the global loader), or their
 * initials when there is none. Decorative: the name is always shown beside it.
 */
export function WorkerAvatar({
  name,
  photo,
  size = "md",
  className,
}: {
  name: string;
  photo: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-green-50 font-bold text-green-700",
        s.box,
        className,
      )}
    >
      {photo ? (
        <Image src={photo} alt="" fill sizes={`${s.px}px`} className="object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
