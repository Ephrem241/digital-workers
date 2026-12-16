import { BadgeCheck, KeyRound, ShieldCheck, Wallet, type LucideIcon } from "lucide-react";
import { Container } from "@/components/ui/container";
import { AUTH_TEXT } from "@/lib/constants";
import { authTrustItems } from "@/lib/home";
import { getVerifiedWorkerCount } from "@/lib/services/workers";

const ICONS: readonly LucideIcon[] = [ShieldCheck, BadgeCheck, Wallet, KeyRound];

/**
 * Four true trust claims under the auth hero (spec 0006): the real verified
 * count (cached public read, never an invented number), then how the
 * platform works.
 */
export async function AuthTrustStrip() {
  const items = authTrustItems(await getVerifiedWorkerCount());
  return <AuthTrustList items={items} />;
}

/** Same strip with the count left out, while it loads. */
export function AuthTrustStripFallback() {
  return <AuthTrustList items={authTrustItems(null)} />;
}

function AuthTrustList({ items }: { items: readonly string[] }) {
  return (
    <section aria-label={AUTH_TEXT.trustLabel} className="bg-surface py-6 lg:py-8">
      <Container>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:gap-x-8 xl:grid-cols-4 xl:gap-0 xl:divide-x xl:divide-border">
          {items.map((item, i) => {
            const Icon = ICONS[i] ?? ShieldCheck;
            return (
              <li key={item} className="flex items-center gap-3 sm:justify-center xl:px-3">
                <Icon aria-hidden="true" className="size-7 shrink-0 text-green lg:size-8" />
                <span className="text-small font-medium text-text sm:text-body lg:text-body-lg xl:whitespace-nowrap">{item}</span>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
