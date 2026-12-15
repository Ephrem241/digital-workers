import { UI_TEXT } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export type PriceLabelProps = {
  /** Price in santim, as read from the server. Display only. */
  amountSantim: number;
  size?: "md" | "lg" | "xl";
  /** Green only on white surfaces (4.65:1); navy anywhere. */
  tone?: "navy" | "green";
  className?: string;
};

export function PriceLabel({ amountSantim, size = "md", tone = "navy", className }: PriceLabelProps) {
  return (
    <p className={cn("flex flex-col", className)}>
      <span className="sr-only">{UI_TEXT.price.unlockFor}: </span>
      <span
        className={cn(
          "font-extrabold whitespace-nowrap tabular-nums",
          tone === "green" ? "text-green" : "text-navy",
          size === "md" ? "text-body" : size === "lg" ? "text-h4" : "text-h3",
        )}
      >
        {formatEtb(amountSantim)}
      </span>
    </p>
  );
}
