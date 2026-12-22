import type { BiscuitSize, MiterSlot } from './types';

/**
 * The biscuit size table (biscuits spec §1) and the few numbers every biscuit reader shares. Imports no document code but types,
 * so `miterSlots.ts` and `document.ts` can read it without a cycle. Millimetres are the source; every export is inches.
 */

/** Every size a slot may name (the load gate's list): the three standard sizes largest first, then the face-frame sizes. */
export const BISCUIT_SIZES: readonly BiscuitSize[] = ['20', '10', '0', 'H9', 'FF'];

/** A size's place in the slot lists' canonical order (code review M6): the standard three smallest first, as they always sorted
 *  (numerically), then H9 and FF. Total, so a list's order never depends on its input order (`Number('H9')` is NaN). */
export function biscuitSizeRank(z: BiscuitSize): number {
  return z === '0' ? 0 : z === '10' ? 1 : z === '20' ? 2 : z === 'H9' ? 3 : 4;
}

/** The sizes Auto may choose from: the standard three, largest first. */
const AUTO_BISCUIT_SIZES: readonly BiscuitSize[] = ['20', '10', '0'];
/** The face-frame sizes, larger first. Each needs a cutter or joiner of its own, so Auto takes one only when the user has said the shop
 *  has it (fu 860); else they are chosen by hand. */
export const SMALL_BISCUIT_SIZES: readonly BiscuitSize[] = ['H9', 'FF'];
/** Auto's order with the shop's small sizes: they come last, so Auto takes one only where no standard size fits. */
export const autoBiscuitSizes = (small: readonly BiscuitSize[] | undefined): readonly BiscuitSize[] =>
  [...AUTO_BISCUIT_SIZES, ...SMALL_BISCUIT_SIZES.filter((z) => small?.includes(z))];

/**
 * The 100 mm blade of the standard joiner, as a radius in inches. Used ONLY for `BISCUIT_ARC_STEP` (the arc sampling step in
 * `miterSlots.ts`); every size's own floor radius is its row's `r` (`biscuitSpec`), so do not read this as a slot's radius.
 */
export const BLADE_RADIUS = 50 / 25.4;

const MM = 25.4;

// L x W x T of the biscuit, the joiner's depth setting (Lamello's sizes, Makita PJ7000's depths), the cutter's radius `r` and
// its kerf `k`; the slot's chord at the face is the chord of the `r` blade at that depth: 2 * sqrt(2 * r * d - d^2).
const TABLE: Record<BiscuitSize, { L: number; W: number; T: number; depth: number; r: number; k: number }> = {
  '0': { L: 47, W: 15, T: 4, depth: 8, r: 50, k: 4 },
  '10': { L: 53, W: 19, T: 4, depth: 10, r: 50, k: 4 },
  '20': { L: 56, W: 23, T: 4, depth: 12.3, r: 50, k: 4 },
  H9: { L: 38, W: 12, T: 3, depth: 6.5, r: 39, k: 3 },
  FF: { L: 30, W: 13, T: 4, depth: 6.75, r: 25.4, k: 4 },
};

/** One size's biscuit and slot numbers, inches: `long` is the slot's chord at the face, `short` its width (the cutter's kerf). */
export function biscuitSpec(size: BiscuitSize): { L: number; W: number; T: number; depth: number; long: number; short: number } {
  const t = TABLE[size];
  const longMm = 2 * Math.sqrt(2 * t.r * t.depth - t.depth * t.depth);
  return { L: t.L / MM, W: t.W / MM, T: t.T / MM, depth: t.depth / MM, long: longMm / MM, short: t.k / MM };
}

/** The ONE biscuit predicate: `biscuit` is stored only on a biscuit slot, never `undefined`. */
export function isBiscuitSlot(s: Pick<MiterSlot, 'biscuit'>): boolean {
  return s.biscuit !== undefined;
}

/** A slot's floor arc radius, derived and never stored: the circle through the chord's ends and the point `depth` deep at its middle. */
export function biscuitArcRadius(long: number, depth: number): number {
  return (long * long / 4 + depth * depth) / (2 * depth);
}
