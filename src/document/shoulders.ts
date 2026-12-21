import type { Board, CutFrom, Dimension } from './types';
import { cutRegion, cutsThatRemoveStock, pocketCells } from './cuts';
import { rectTenonAt } from './rectTenons';
import { innerShoulderAt, tenonAt } from './roundTenons';
import { endCutOf } from './angleCuts';
import { EPS } from './tolerance';

/** The face a curve sits on (fu 417): `dim`, the in-face dimension that is not the run's `d`, and the `side` of it. */
interface CurveEdge { dim: Dimension; side: CutFrom }

/** The inner bound of the end-reaching cuts, when (a) holds; else null. */
function cutShoulder(b: Board, d: Dimension, end: CutFrom, edge: CurveEdge): number | null {
  const reaching: number[] = [];
  let onEdge = false;
  for (const cut of cutsThatRemoveStock(b)) {
    const r = cutRegion(b, cut);
    const [lo, hi] = r[d];
    if (end === 'min' ? lo > EPS : hi < b[d] - EPS) continue;
    // A cut spanning the whole of d (a long rabbet or groove) is not an end cut: it joins neither set.
    if (hi - lo >= b[d] - EPS) continue;
    reaching.push(end === 'min' ? hi : lo);
    const [elo, ehi] = r[edge.dim];
    if (edge.side === 'min' ? elo <= EPS : ehi >= b[edge.dim] - EPS) onEdge = true;
  }
  if (!onEdge) return null;
  const s = reaching[0]!;
  if (reaching.some((x) => Math.abs(x - s) > EPS)) return null;
  // The stock left in the slab between s and the end must be one box (or nothing): its cells fill their bounding box.
  const [slabLo, slabHi] = end === 'min' ? [0, s] : [s, b[d]];
  const others = (['length', 'width', 'thickness'] as const).filter((x) => x !== d);
  const box = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
  let filled = 0;
  for (const cell of pocketCells(b)) {
    const lo = Math.max(cell[d][0], slabLo);
    const hi = Math.min(cell[d][1], slabHi);
    if (hi - lo <= EPS) continue;
    const spans = [[lo, hi] as const, ...others.map((x) => cell[x])];
    let v = 1;
    spans.forEach(([a, z], i) => { box.lo[i] = Math.min(box.lo[i]!, a); box.hi[i] = Math.max(box.hi[i]!, z); v *= z - a; });
    filled += v;
  }
  if (filled > 0) {
    const bounding = box.hi.reduce((v, h, i) => v * (h - box.lo[i]!), 1);
    if (bounding - filled > EPS * Math.max(1, bounding)) return null;
  }
  return s;
}

/**
 * THE shoulder home (fu 417): where a part's own features end the run of an edge at a part end, read off the part alone.
 *
 * A shoulder is asked for ONE edge, `CurveEdge`: the face a curve sits on (`dim`, the in-face dimension that is not the
 * run's `d`, and the `side` of it). Coordinates are local, measured from `d`'s min, as stored geometry is. Nothing here is
 * stored; every call derives from the part.
 *
 * Three sources, each at one end:
 * - (a) A tenon-shaped end, cut back on the edge. Take the stock-removing rectangular cuts whose region reaches that end face
 *   along `d`, spans less than the whole of `d`, and reaches the edge's face. There must be at least one, and EVERY cut that
 *   reaches the end face along `d` and spans less than the whole of `d` (the edge's or not) must share one inner bound `s` (within 1e-9). The stock left in the
 *   slab between `s` and the end, over the whole section, must be nothing or exactly one box. Then `s` is the shoulder.
 *   Admitted: joinery's mortise-tenon and a hand-cut tenon of its shape; a stopped dado's notch, or a single end rabbet, on
 *   the curve's edge. Refused: box-joint sockets (the remainder is in pieces), a full-length rabbet or groove along a long
 *   edge (it does not cut the edge back at the end), a notch on the opposite edge, a half-lap leaving the edge whole, two end
 *   cuts of different depths.
 * - (b) A stored rect tenon (faulted or not: its length declares the shoulder). Length ends only. It is edge-blind on purpose: bowing
 *   into a tenon would fault it, so the shoulder holds on every edge. On a square end the
 *   shoulder is `length` of the tenon from the end. On an end with an angle cut the plane's foot on the edge is not
 *   well defined here, so (b) gives nothing (Claude's call, spec D1(b)'s "or null").
 * - (c) A round tenon (faulted or not), length ends only: `innerShoulderAt` (a sloped shoulder's innermost corner, fu 478, the station
 *   its own fault zone starts from, so a run to the shoulder never enters it).
 *
 * Sources that both give a value and differ by more than 1e-9 give null. Otherwise the value is (a)'s, else (b)'s, else (c)'s.
 * A part with no cuts and no tenons returns null without allocating.
 */
export function endShoulder(b: Board, d: Dimension, end: CutFrom, edge: CurveEdge): number | null {
  if (b.cuts.length === 0 && !b.rectTenons && !b.tenons) return null;
  const found: number[] = [];
  const a = cutShoulder(b, d, end, edge);
  if (a !== null) found.push(a);
  if (d === 'length') {
    const rt = rectTenonAt(b, end);
    if (rt && endCutOf(b, end) === null) found.push(end === 'min' ? rt.length : b.length - rt.length);
    const t = tenonAt(b, end);
    if (t) found.push(innerShoulderAt(b, t));
  }
  if (found.length === 0) return null;
  if (found.some((x) => Math.abs(x - found[0]!) > EPS)) return null;
  return found[0]!;
}

/** The run of the edge along `d`, local from `d`'s min: shoulder to shoulder, or to the edge's end where an end has no shoulder (`shouldered`: either end has one). */
export function runOf(b: Board, d: Dimension, edge: CurveEdge): { lo: number; hi: number; shouldered: boolean } {
  const lo = endShoulder(b, d, 'min', edge);
  const hi = endShoulder(b, d, 'max', edge);
  return { lo: lo ?? 0, hi: hi ?? b[d], shouldered: lo !== null || hi !== null };
}
