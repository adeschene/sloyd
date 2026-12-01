import type { DominoSize } from './types';

/**
 * The Domino catalogue (Dominos spec §3, fu 899): the DF 500 range, the ONE table. Millimetres, thickness x width x length, as
 * the maker prints them; `dominoDims` converts once to inches (inv 52: stored lengths are inches). The model keeps the NOMINAL length.
 */
const DOMINOS: Record<DominoSize, { t: number; w: number; l: number }> = {
  '4x20': { t: 4, w: 17, l: 20 },
  '5x30': { t: 5, w: 19, l: 30 },
  '6x40': { t: 6, w: 20, l: 40 },
  '8x40': { t: 8, w: 22, l: 40 },
  '8x50': { t: 8, w: 22, l: 50 },
  '10x50': { t: 10, w: 24, l: 50 },
};

/** Every size, in table order (smallest first). The loader's gate: DERIVED from the table, so a size added to the type and the
 *  table can never be missing from it (a hand-kept list would let the loader drop the new size's mortises). */
export const DOMINO_SIZES: readonly DominoSize[] = Object.keys(DOMINOS) as DominoSize[];

/** A Domino's thickness, width and length in inches: each mm value DIVIDED by 25.4, exactly as parseLength stores a typed mm
 *  (`n / MM_PER_INCH`). The 25.4 is written here rather than imported, as `holes.ts`' `mm` does: this module produces no text, so
 *  it does not import `units` (the `→ units` edge rule). */
export function dominoDims(size: DominoSize): { thickness: number; width: number; length: number } {
  const d = DOMINOS[size];
  return { thickness: d.t / 25.4, width: d.w / 25.4, length: d.l / 25.4 };
}
