import {
  Baby,
  BookOpen,
  Briefcase,
  Car,
  ChefHat,
  HeartHandshake,
  House,
  Truck,
  type LucideIcon,
} from "lucide-react";

/**
 * Categories live in the database; this maps a category's slug to an icon.
 * Unknown slugs (categories admins add later) fall back to Briefcase.
 */
const icons: Record<string, LucideIcon> = {
  nannies: Baby,
  drivers: Car,
  "delivery-workers": Truck,
  houseworkers: House,
  chefs: ChefHat,
  tutors: BookOpen,
  caregivers: HeartHandshake,
  "other-professionals": Briefcase,
};

export function CategoryIcon({ slug, className }: { slug: string; className?: string }) {
  const Icon = icons[slug] ?? Briefcase;
  return <Icon aria-hidden="true" className={className} />;
}
