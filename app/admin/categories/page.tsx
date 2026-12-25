import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/constants";

/** Categories moved to Settings (spec 0016). Old links still work. */
export default function AdminCategoriesPage() {
  redirect(ROUTES.adminCategories);
}
