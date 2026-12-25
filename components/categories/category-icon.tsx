import Image from "next/image";
import {
  Baby,
  Bike,
  Briefcase,
  CarFront,
  ChefHat,
  GraduationCap,
  HeartHandshake,
  House,
  LayoutGrid,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Categories live in the database; this maps a category's slug to an icon.
 * Unknown slugs (categories admins add later) fall back to Briefcase.
 */
const icons: Record<string, LucideIcon> = {
  nannies: Baby,
  drivers: CarFront,
  "delivery-workers": Bike,
  houseworkers: House,
  chefs: ChefHat,
  tutors: GraduationCap,
  caregivers: HeartHandshake,
  "other-professionals": LayoutGrid,
};

export function CategoryIcon({
  slug,
  iconKey,
  className,
}: {
  slug: string;
  /** An uploaded icon (spec 0016); it replaces the built-in one. */
  iconKey?: string | null;
  className?: string;
}) {
  if (iconKey) {
    return <Image src={iconKey} alt="" width={96} height={96} className={cn("object-contain", className)} />;
  }
  const Icon = icons[slug] ?? Briefcase;
  return <Icon aria-hidden="true" className={className} />;
}
