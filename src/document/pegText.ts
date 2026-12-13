import type { Peg } from './pegs';
import { ceilToTick, formatLength, type Units } from '../units/length';

/**
 * The words for drawbore pegs as cut-list pieces (fu 1057): THE one home (invariant 19) of the cut list's Pegs block. Lengths go
 * through `units/length.ts` with the document's units (inv 52). Words approved in the copy review (fu 1068).
 */

/** The Pegs block's heading, and its region's accessible name. */
export const PEGS_HEADING = 'Pegs';

/** One Pegs row: `N × <length> × <section> × <section>, <material>, drive through a <diameter> dowel plate, point one end`. Length and section
 *  are BLANK sizes, rounded UP to the display tick (`ceilToTick`, as `wedgeRowLine`); the diameter is the bore's, exact;
 *  `materialLabel` is the catalog label. */
export function pegRowLine(qty: number, p: Peg, materialLabel: string, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  const s = f(ceilToTick(p.section, units));
  return `${qty} × ${f(ceilToTick(p.length, units))} × ${s} × ${s}, ${materialLabel}, drive through a ${f(p.diameter)} dowel plate, point one end`;
}

/** A peg piece's name in Buying (its planing note, a board layout's key), shared by every piece of Pegs row `n`. */
export const pegPieceName = (n: number) => `Pegs, row ${n}`;

/** Buying's planing note for a Pegs row's pieces (by the piece), said once per row: `Pegs, row 7: resaw or plane 3/4" stock to
 *  5/16", then split or rip the pegs square, the grain running straight along their length`. Words approved in the copy review (fu 1068). */
export const pegPlaneNote = (name: string, stock: string, thickness: string) =>
  `${name}: resaw or plane ${stock} stock to ${thickness}, then split or rip the pegs square, the grain running straight along their length`;

/** Buying's label for one material's pegs at one section (board-foot and sheet lines): `Oak — 5/16" pegs`. */
export const pegStockLabel = (material: string, thickness: number, units: Units) => `${material} — ${formatLength(thickness, units)} pegs`;
