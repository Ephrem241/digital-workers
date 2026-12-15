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

export function CategoryIcon({ slug, className }: { slug: string; className?: string }) {
  const Icon = icons[slug] ?? Briefcase;
  return <Icon aria-hidden="true" className={className} />;
}
