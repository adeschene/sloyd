import type { Wedge } from './wedges';
import { ceilToTick, formatLength, type Units } from '../units/length';

/**
 * The words for wedges as cut-list pieces (fu 751, wedge pieces spec): THE one home (invariant 19) of the cut list's Wedges
 * block. Lengths go through `units/length.ts` with the document's units (inv 52). Draft words (copy review).
 */

/** The cut list's Wedges block heading (its section's accessible name). */
export const WEDGES_HEADING = 'Wedges';

/** One Wedges row: `N × <length> × <width> × <fat end>, <material>, cut to a wedge, trim flush`. All three are BLANK sizes, each
 *  rounded UP to the display tick (`ceilToTick`: a blank never reads short, `keyRowLine`'s rule; the fat end too, by controller
 *  ruling on Task 1's review); `materialLabel` is the catalog label. */
export function wedgeRowLine(qty: number, w: Wedge, materialLabel: string, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `${qty} × ${f(ceilToTick(w.length, units))} × ${f(ceilToTick(w.width, units))} × ${f(ceilToTick(w.thickness, units))}, ${materialLabel}, cut to a wedge, trim flush`;
}

/** A wedge piece's name in Buying (its planing note, a board layout's key), shared by every piece of Wedges row `n`. */
export const wedgePieceName = (n: number) => `Wedges, row ${n}`;

/** Buying's planing note for a Wedges row's pieces (by the piece), said once per row: `Wedges, row 7: resaw or plane 3/4" stock to
 *  3/16", then cut the wedges with the grain along their length`. Draft words (copy review). */
export const wedgePlaneNote = (name: string, stock: string, thickness: string) =>
  `${name}: resaw or plane ${stock} stock to ${thickness}, then cut the wedges with the grain along their length`;

/** Buying's label for one material's wedges at one thickness (board-foot and sheet lines): `Oak — 3/16" wedges`. */
export const wedgeStockLabel = (material: string, thickness: number, units: Units) => `${material} — ${formatLength(thickness, units)} wedges`;
