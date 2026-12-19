import type { Band, BandType, Board, CutFrom, Dimension, FlatDocument } from './types';
import { coreSize, cutStock } from './banding';
import { fingerSets } from './boxJoints';
import { dovetailsOf } from './dovetailModel';

/**
 * Proud ends (fu 487/499, proud ends spec; inv 72): the ONE home of the proud allowance. The model is the FINISHED, flush joint
 * and is never changed; a proud end is only what is CUT: the part `stock.proud` longer at each box-jointed or THROUGH-dovetailed
 * end, so its fingers, tails or pins stand proud and are sanded or planed flush after glue-up. Recognised, never stored.
 */

/** A part end the allowance lengthens: its dimension, its end, and what stands proud there. */
export interface ProudEnd { dim: Dimension; end: CutFrom; what: 'fingers' | 'tails' | 'pins' }

const ORDER: [Dimension, CutFrom][] = [['length', 'min'], ['length', 'max'], ['width', 'min'], ['width', 'max']];

/** An end band on `(dim, end)` (`BAND_SIDES`: the side `across` that dimension from that end). */
const bandedAt = (bands: readonly Band[], dim: Dimension, end: CutFrom) => bands.some((b) => b.side.across === dim && b.side.from === end);

/**
 * The part's proud ends, in the order length min, length max, width min, width max: each end with a recognised finger set
 * (`fingerSets`) or a stored THROUGH dovetail (no `lap`; a half-blind or lipped one stops in its sockets: spec §2 non-goal), and
 * no band on that end (a band there is cut at its core, which a proud end would contradict: the end is left flush, spec §4.2).
 */
export function proudEnds(board: Board): ProudEnd[] {
  const fingers = fingerSets(board);
  const tails = dovetailsOf(board).filter((d) => d.lap === undefined);
  const out: ProudEnd[] = [];
  for (const [dim, end] of ORDER) {
    if (bandedAt(board.bands, dim, end)) continue;
    if (fingers.some((s) => s.dim === dim && s.end === end)) { out.push({ dim, end, what: 'fingers' }); continue; }
    const d = tails.find((t) => t.dim === dim && t.end === end);
    if (d) out.push({ dim, end, what: d.role });
  }
  return out;
}

/** What a dimension grows by: the allowance once per proud end on it. */
function growth(ends: readonly ProudEnd[], proud: number): { length: number; width: number } {
  const n = (dim: Dimension) => ends.filter((e) => e.dim === dim).length * proud;
  return { length: n('length'), width: n('width') };
}

/** The size a part is CUT at: its banding core (inv 54) plus the allowance at each proud end. The core itself when `proud` is 0. */
export function cutSize(board: Board, types: readonly BandType[], proud: number): { length: number; width: number; thickness: number } {
  const core = coreSize(board, types);
  if (!(proud > 0)) return core;
  const g = growth(proudEnds(board), proud);
  return g.length === 0 && g.width === 0 ? core : { ...core, length: core.length + g.length, width: core.width + g.width };
}

/**
 * `cutStock` (banding.ts: every part at its core, index for index with `doc.boards`, then the edging strips) with each part's
 * proud ends added. The SAME array when the allowance is 0, and the same part object where a part has no proud end, so memoised
 * readers do not churn.
 */
export function proudCutStock(doc: Pick<FlatDocument, 'boards' | 'bandTypes' | 'stock'>): Board[] {
  const stock = cutStock(doc);
  const proud = doc.stock.proud;
  if (!(proud > 0)) return stock;
  return stock.map((b, i) => {
    if (i >= doc.boards.length) return b;
    const g = growth(proudEnds(doc.boards[i]!), proud);
    return g.length === 0 && g.width === 0 ? b : { ...b, length: b.length + g.length, width: b.width + g.width };
  });
}
