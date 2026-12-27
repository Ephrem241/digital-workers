import { initials } from "@/lib/worker-profile";
import { cn } from "@/lib/utils";

/** The customer's account picture over their initials, which show when there is none or it does not load. */
export function CustomerAvatar({ name, image, className }: { name: string; image: string | null; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("relative inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy-50 text-caption font-bold text-navy", className)}
    >
      {name && initials(name)}
      {image && (
        // An address of the sign-in service, so our own image resizing does not apply.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" referrerPolicy="no-referrer" loading="lazy" className="absolute inset-0 size-full object-cover" />
      )}
    </span>
  );
}
