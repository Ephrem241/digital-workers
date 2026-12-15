import { Clock, ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { UI_TEXT } from "@/lib/constants";
import type { VerificationStatus } from "@/types";

const config: Record<VerificationStatus, { tone: BadgeTone; Icon: typeof ShieldCheck }> = {
  verified: { tone: "success", Icon: ShieldCheck },
  pending: { tone: "warning", Icon: Clock },
  rejected: { tone: "error", Icon: ShieldX },
  suspended: { tone: "neutral", Icon: ShieldAlert },
};

/** Icon plus text label: status is never shown by colour alone. */
export function VerificationBadge({
  status,
  appearance = "tint",
  size = "sm",
  className,
}: {
  status: VerificationStatus;
  /** outline: white pill with a coloured border, for use over a photo. */
  appearance?: "tint" | "outline";
  size?: "sm" | "md";
  className?: string;
}) {
  const { tone, Icon } = config[status];
  return (
    <Badge tone={tone} appearance={appearance} size={size} icon={<Icon />} className={className}>
      {UI_TEXT.verification[status]}
    </Badge>
  );
}
