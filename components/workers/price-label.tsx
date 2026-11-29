import { UI_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export type PriceLabelProps = {
  /** Price in santim, as read from the server. Display only. */
  amountSantim: number;
  size?: "md" | "lg";
  className?: string;
};

export function PriceLabel({ amountSantim, size = "md", className }: PriceLabelProps) {
  return (
    <p className={cn("flex flex-col", className)}>
      <span className="sr-only">{UI_TEXT.price.unlockFor}: </span>
      <span
        className={cn(
          "font-bold whitespace-nowrap text-navy tabular-nums",
          size === "md" ? "text-body" : "text-h4",
        )}
      >
        {formatEtb(amountSantim)}
      </span>
    </p>
  );
}
