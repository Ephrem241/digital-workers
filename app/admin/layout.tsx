import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminNav, AdminNavLinks } from "@/components/admin/admin-nav";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";
import { Container } from "@/components/ui/container";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

export const metadata: Metadata = {
  title: { template: `%s · ${ADMIN_TEXT.label}`, default: ADMIN_TEXT.label },
  robots: { index: false, follow: false },
};

/**
 * Frame for every admin page. Static: it shows no data, so it renders before
 * the admin check. Each page checks the admin (requireAdmin) inside its own
 * <Suspense> boundary, and the database checks again on every read and write.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader currentHref={ROUTES.admin} />
      <main id="main" className="flex-1 py-10 sm:py-14">
        <Container>
          <div className="flex flex-col gap-8">
            <p className="text-small font-semibold tracking-wide text-green-700 uppercase">{ADMIN_TEXT.label}</p>
            <Suspense fallback={<AdminNavLinks pathname={null} />}>
              <AdminNav />
            </Suspense>
            {children}
          </div>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
