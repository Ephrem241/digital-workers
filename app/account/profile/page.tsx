import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountFrame } from "@/components/account/account-frame";
import { EditNameForm } from "@/components/forms/edit-name-form";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/services/auth";

export const metadata: Metadata = { title: ACCOUNT_TEXT.profile.title, robots: { index: false } };

export default function AccountProfilePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <AccountFrame section="contacts" heading={<h1 className="text-h2">{ACCOUNT_TEXT.profile.heading}</h1>}>
      <p className="text-muted">{ACCOUNT_TEXT.profile.text}</p>
      <Suspense fallback={<p className="sr-only">{ACCOUNT_TEXT.loading}</p>}>
        {searchParams.then((sp) => (
          <ProfileContent updated={sp.updated === "name"} />
        ))}
      </Suspense>
    </AccountFrame>
  );
}

async function ProfileContent({ updated }: { updated: boolean }) {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.loginThen(ROUTES.accountProfile));

  return (
    <>
      {updated && <div role="status"><p className="text-small font-medium text-green-700">{ACCOUNT_TEXT.nameChanged}</p></div>}
      <EditNameForm currentName={user.fullName} />
    </>
  );
}
