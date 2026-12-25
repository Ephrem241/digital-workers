import type { PaymentProvider } from "./provider.ts";

/**
 * The providers this project can talk to. Empty: none has been chosen. Add
 * one only with its real integration, and enable its payment_providers row
 * only after real test payments passed (docs/contact-unlocking.md).
 */
const PROVIDERS: readonly PaymentProvider[] = [];

export function findProvider(
  code: string,
  providers: readonly PaymentProvider[] = PROVIDERS,
): PaymentProvider | null {
  return providers.find((p) => p.code === code) ?? null;
}
