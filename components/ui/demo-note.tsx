import { FlaskConical } from "lucide-react";
import { UI_TEXT } from "@/lib/constants";
import { Badge } from "./badge";

/** Marks a section as development demo content. */
export function DemoNote({ className }: { className?: string }) {
  return (
    <p className={className}>
      <Badge tone="info" icon={<FlaskConical />}>
        {UI_TEXT.demo.sectionNote}
      </Badge>
    </p>
  );
}
