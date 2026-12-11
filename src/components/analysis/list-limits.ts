// Cards shown on the phone before "Vis alle {n}" (Meinich, 2026-11-13), and
// rows shown in the desktop table before it (Story 5.8), besides every
// excluded row. In a module of its own, without React or Next.js imports,
// so the e2e specs can read them in Node. Named phone-cards.ts until the
// review of Story 5.8, when the desktop limit joined it.
export const PHONE_CARDS = 8;
export const DESKTOP_ROWS = 20;

/**
 * Whether a peer list hides the row at `index` until "Vis alle" (Story 5.8
 * for the desktop table, Story 5.9 for the phone cards; FR-17): a row past
 * the first `limit` that is not excluded. An excluded row is always shown,
 * in the list's order, so "Ta med igjen" stays within reach. The one rule
 * of both lists, with `DESKTOP_ROWS` or `PHONE_CARDS` as the limit.
 */
export function isRest(row: { readonly excluded: boolean }, index: number, limit: number): boolean {
  return index >= limit && !row.excluded;
}
