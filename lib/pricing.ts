/**
 * Money is stored as integer santim (1 ETB = 100 santim). This module only
 * formats amounts for display; the amount charged is always decided on the
 * server.
 */

export const SANTIM_PER_BIRR = 100;

/** Format an integer santim amount as "ETB 50" or "ETB 50.25". */
export function formatEtb(santim: number): string {
  if (!Number.isSafeInteger(santim) || santim < 0) {
    throw new RangeError(`Invalid santim amount: ${santim}`);
  }
  const birr = Math.floor(santim / SANTIM_PER_BIRR);
  const rest = santim % SANTIM_PER_BIRR;
  const whole = birr.toLocaleString("en-US");
  return rest === 0
    ? `ETB ${whole}`
    : `ETB ${whole}.${String(rest).padStart(2, "0")}`;
}
