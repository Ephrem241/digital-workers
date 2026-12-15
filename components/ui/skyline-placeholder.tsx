import { ImageOff } from "lucide-react";
import { UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * MARKED PLACEHOLDER for the city skyline illustration shown on the design
 * system board. Replace with the real asset once it is provided (spec 0001,
 * "Assets"). Deliberately plain so it is never mistaken for final artwork.
 */
export function SkylinePlaceholder({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center justify-center gap-2 rounded-card border border-dashed border-white/40 px-3 py-4 text-center text-caption text-white/85",
        className,
      )}
    >
      <ImageOff aria-hidden="true" className="size-icon-sm shrink-0" />
      <span>{UI_TEXT.placeholder.skyline}</span>
    </div>
  );
}
