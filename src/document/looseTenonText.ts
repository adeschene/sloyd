import type { LooseTenon } from './looseTenons';
import { ceilToTick, formatLength, type Units } from '../units/length';

/**
 * The words for loose tenons (fu 674, loose tenons spec §5, §7): THE one home (invariant 19) of the cut list's Loose tenons block
 * and Buying's loose-tenon strings, and (Task 5) the planner's sentences. Lengths go through `units/length.ts` with the
 * document's units (inv 52). Copy draft, copy review owed.
 */

/** The cut list's Loose tenons block heading (spec §5). */
export const LOOSE_TENONS_HEADING = 'Loose tenons';

/** One Loose tenons row (spec §5): `N × <length> × <width> × <thickness>, <material>, loose tenons`, every length through the
 *  document's units (inv 52); `material` is the catalog label. The length is the blank, already rounded UP to the grid by the
 *  cut list; a coarser display precision rounds it UP again (`ceilToTick`: a blank never reads short, `keyRowLine`'s rule). */
export function looseTenonRowLine(qty: number, t: LooseTenon, materialLabel: string, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `${qty} × ${f(ceilToTick(t.length, units))} × ${f(t.width)} × ${f(t.thickness)}, ${materialLabel}, loose tenons`;
}

/** A loose tenon piece's name in Buying (its planing note, a board layout's key), shared by every piece of row `n`. */
export const looseTenonPieceName = (n: number) => `Loose tenons, row ${n}`;

/** Buying's label for one material's loose tenons at one thickness (board-foot and sheet lines): `Oak — 1/4" loose tenons`. */
export const looseTenonStockLabel = (material: string, thickness: number, units: Units) =>
  `${material} — ${formatLength(thickness, units)} loose tenons`;
