import type { BiscuitSize, MiterSlot } from './types';

/**
 * The biscuit size table (biscuits spec §1) and the few numbers every biscuit reader shares. Imports no document code but types,
 * so `miterSlots.ts` and `document.ts` can read it without a cycle. Millimetres are the source; every export is inches.
 */

/** The sizes, largest first (Auto's order). */
export const BISCUIT_SIZES: readonly BiscuitSize[] = ['20', '10', '0'];

/** The joiner's 100 mm blade, as a radius in inches. */
export const BLADE_RADIUS = 50 / 25.4;

const MM = 25.4;

// L x W x T of the biscuit and the joiner's depth setting (Lamello's sizes, Makita PJ7000's depths); the slot's chord at the face
// is the chord of the 50 mm blade at that depth: 2 * sqrt(2 * 50 * d - d^2).
const TABLE: Record<BiscuitSize, { L: number; W: number; T: number; depth: number }> = {
  '0': { L: 47, W: 15, T: 4, depth: 8 },
  '10': { L: 53, W: 19, T: 4, depth: 10 },
  '20': { L: 56, W: 23, T: 4, depth: 12.3 },
};

/** One size's biscuit and slot numbers, inches: `long` is the slot's chord at the face, `short` its width (the cutter, 4 mm). */
export function biscuitSpec(size: BiscuitSize): { L: number; W: number; T: number; depth: number; long: number; short: number } {
  const t = TABLE[size];
  const longMm = 2 * Math.sqrt(2 * 50 * t.depth - t.depth * t.depth);
  return { L: t.L / MM, W: t.W / MM, T: t.T / MM, depth: t.depth / MM, long: longMm / MM, short: t.T / MM };
}

/** The ONE biscuit predicate: `biscuit` is stored only on a biscuit slot, never `undefined`. */
export function isBiscuitSlot(s: Pick<MiterSlot, 'biscuit'>): boolean {
  return s.biscuit !== undefined;
}

/** A slot's floor arc radius, derived and never stored: the circle through the chord's ends and the point `depth` deep at its middle. */
export function biscuitArcRadius(long: number, depth: number): number {
  return (long * long / 4 + depth * depth) / (2 * depth);
}
