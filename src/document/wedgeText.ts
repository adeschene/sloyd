import type { Wedge } from './wedges';
import { ceilToTick, floorToTick, formatLength, formatMm, imperialAt, isMetric, type Units } from '../units/length';

/**
 * The words for wedges as cut-list pieces (fu 751, wedge pieces spec): THE one home (invariant 19) of the cut list's Wedges
 * block. Lengths go through `units/length.ts` with the document's units (inv 52). Draft words (copy review).
 */

/** The cut list's Wedges block heading (its section's accessible name). */
export const WEDGES_HEADING = 'Wedges';

/** A wedge's size as it is CUT: rounded UP to the display tick (a blank never reads short, `keyRowLine`'s rule). A FOX wedge's (flared
 *  mortises spec M13, fu 753) DOWN, its fat end to 1/64" or 0.1 mm: a hair too long, wide or thick and its joint never closes, and at the display
 *  tick the taper could round away to the kerf's own width. The row, Buying's piece and its note all read these. */
export function wedgeCut(w: Pick<Wedge, 'length' | 'width' | 'thickness' | 'fox'>, units: Units): { length: number; width: number; thickness: number } {
  if (!w.fox) return { length: ceilToTick(w.length, units), width: ceilToTick(w.width, units), thickness: ceilToTick(w.thickness, units) };
  const fine = isMetric(units) ? floorToTick(w.thickness * 10, units) / 10 : floorToTick(w.thickness, imperialAt(Math.max(64, units.precision)));
  return { length: floorToTick(w.length, units), width: floorToTick(w.width, units), thickness: fine };
}

/** A wedge's fat end in words: at the display's precision, or finer where the value (a fox wedge's) lies between two ticks. */
export const wedgeFatText = (x: number, units: Units) => (Math.abs(ceilToTick(x, units) - x) <= 1e-6 ? formatLength(x, units)
  : isMetric(units) ? formatMm(x, 1) : formatLength(x, imperialAt(Math.max(64, units.precision))));

/** One Wedges row: `N × <length> × <width> × <fat end>, <material>, cut to a wedge, trim flush` (a fox wedge's: `cut to a wedge, driven by
 *  the mortise's floor`). Sizes as cut (`wedgeCut`); `materialLabel` is the catalog label. */
export function wedgeRowLine(qty: number, w: Wedge, materialLabel: string, units: Units): string {
  const c = wedgeCut(w, units);
  return `${qty} × ${formatLength(c.length, units)} × ${formatLength(c.width, units)} × ${wedgeFatText(c.thickness, units)}, ${materialLabel}, cut to a wedge, ${w.fox ? "driven by the mortise's floor" : 'trim flush'}`;
}

/** A wedge piece's name in Buying (its planing note, a board layout's key), shared by every piece of Wedges row `n`. */
export const wedgePieceName = (n: number) => `Wedges, row ${n}`;

/** Buying's planing note for a Wedges row's pieces (by the piece), said once per row: `Wedges, row 7: resaw or plane 3/4" stock to
 *  3/16", then cut the wedges with the grain along their length`. Draft words (copy review). */
export const wedgePlaneNote = (name: string, stock: string, thickness: string) =>
  `${name}: resaw or plane ${stock} stock to ${thickness}, then cut the wedges with the grain along their length`;

/** Buying's label for one material's wedges at one thickness (board-foot and sheet lines): `Oak — 3/16" wedges`. */
export const wedgeStockLabel = (material: string, thickness: number, units: Units) => `${material} — ${wedgeFatText(thickness, units)} wedges`;
