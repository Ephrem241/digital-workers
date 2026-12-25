/** Counting profile views (spec 0015). No imports, so this file can be unit-tested directly. */

const BOT = /(?<!cu)bot\b|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|telegram|curl|wget|python|node-fetch|axios/i;

/** Programs that say what they are. A missing name is a program too. */
export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT.test(userAgent);
}

/** sessionStorage key: a tab counts each worker once. */
export const viewKey = (workerId: string) => `dw-viewed-${workerId}`;
