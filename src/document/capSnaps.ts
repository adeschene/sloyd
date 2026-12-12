import type { BandType, Board } from './types';
import type { V3 } from './angleCuts';
import { partGeometry } from './bodies';
import { axisFrame, DIMENSION_ORDER, fromWorldOffset } from './geometry';
import { holeRing, tiltedHole } from './holes';
import { drawnBottom, drawnMouth, type MortiseShape } from './mortises';
import { leanMap } from './lean';
import { sectionAxisIndex, sectionCaps, type Section } from './section';
import { snapPointsFor, toWorld, type BoardSnapPoint } from './snapPoints';

/**
 * Snap points on a section cap (cap snaps spec, fu 349; invariant 51): where the part's DRAWN SHARP lines cross the plane, kept
 * only on the cap's outline, plus a square headless bore's centre where the plane cuts across it. A document-layer leaf
 * beside `lineFaces.ts`: the tools and the store (held-point survival, inv 24) read it; nothing here imports viewport.
 *
 * - The part's own edges (`partGeometry(b).edges`) carry no facet lines (inv 16), so their crossings are the cut's real corners
 *   (box, rect cut, angle cut, a curve's sharp vertex, a tenon's, a dovetail's); a facet of a bore or an arc is never offered.
 * - A mortise is hole-like (not in the bodies, so not in `edges`): its drawn rings' edges (the stadium on a round-ended one) and,
 *   on a SQUARE-ended one, its four wall edges; a stepped mortise's step likewise. The step's shared inner edge is not drawn;
 *   the outline filter drops its crossing, which lies inside the opening.
 * - A crossing is kept only at a CORNER of the cap's outline (`sectionCaps`: a vertex where it turns), which drops one inside a
 *   subtracted void and one in the middle of a straight run (a stepped mortise's undrawn inner edge).
 * - Exact on the plane: computed board-local at the plane's own local coordinate, mapped to world, and the section axis's world
 *   coordinate then ASSIGNED `s.at`, never computed back (inv 25's spirit: Tape reads no noise across the cut).
 * - Not offered (v1, fu 1046): a LEANING part (its cut is not one of its own axis planes), a bore cut along its axis, a headed or
 *   tilted bore's centre, slots and kerfs. Move and Tape are refused while exploded, so no explode offset is taken.
 */

/** On the plane, board-local: far below any 1/64" feature, far above the clipped vertices' noise. */
const PLANE_EPS = 1e-9;
/** On the outline, world inches: the cap's segments are clipped polygons' edges, ~1e-14 off the true lines. */
const OUTLINE_EPS = 1e-6;

const close = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]!) <= 1e-9);

function distanceToSegment(p: readonly number[], a: readonly number[], b: readonly number[]): number {
  const d = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
  const w = [p[0]! - a[0]!, p[1]! - a[1]!, p[2]! - a[2]!];
  const dd = d[0]! * d[0]! + d[1]! * d[1]! + d[2]! * d[2]!;
  const t = dd === 0 ? 0 : Math.max(0, Math.min(1, (w[0]! * d[0]! + w[1]! * d[1]! + w[2]! * d[2]!) / dd));
  return Math.hypot(w[0]! - t * d[0]!, w[1]! - t * d[1]!, w[2]! - t * d[2]!);
}

/** Where segment a→b (not lying in it) meets the board-local plane `p[li] = u`: none or one point (an end on the plane). */
function crossings(a: readonly number[], b: readonly number[], li: number, u: number): V3[] {
  const da = a[li]! - u;
  const db = b[li]! - u;
  const on = (p: readonly number[]): V3 => { const q: V3 = [p[0]!, p[1]!, p[2]!]; q[li] = u; return q; };
  const inA = Math.abs(da) <= PLANE_EPS;
  const inB = Math.abs(db) <= PLANE_EPS;
  if (inA || inB) return [...(inA ? [on(a)] : []), ...(inB ? [on(b)] : [])];
  if (da * db > 0) return [];
  const t = da / (da - db);
  return [on([a[0]! + t * (b[0]! - a[0]!), a[1]! + t * (b[1]! - a[1]!), a[2]! + t * (b[2]! - a[2]!)])];
}

/** A mortise's drawn sharp edges, board-local: each ring's edges, and on a square-ended one the walls (cap snaps spec §2). */
function mortiseEdges(m: MortiseShape): [readonly number[], readonly number[]][] {
  const out: [readonly number[], readonly number[]][] = [];
  const ring = (r: readonly (readonly number[])[]) => r.forEach((p, i) => out.push([p, r[(i + 1) % r.length]!]));
  const mouth = drawnMouth(m);
  const bottom = drawnBottom(m);
  ring(mouth);
  ring(bottom);
  if (!m.round) for (let i = 0; i < 4; i += 1) out.push([m.mouth[i]!, m.bottom[i]!]);
  if (m.haunch) {
    ring(m.haunch.mouth);
    ring(m.haunch.bottom);
    for (let i = 0; i < 4; i += 1) out.push([m.haunch.mouth[i]!, m.haunch.bottom[i]!]);
  }
  return out;
}

/** The cap's points on `board` (only those not already in `lattice`, the part's `snapPointsFor`), or none. */
function capOnly(board: Board, s: Section, lattice: readonly BoardSnapPoint[]): BoardSnapPoint[] {
  if (leanMap(board)) return [];
  const k = sectionAxisIndex(s.axis);
  const frame = axisFrame(board);
  const dim = frame[k]!.dim;
  const li = DIMENSION_ORDER.indexOf(dim);
  const u = fromWorldOffset(board, k, s.at - board.position[k]!);
  if (u < -PLANE_EPS || u > board[dim] + PLANE_EPS) return [];
  const cap = sectionCaps(board, s);
  if (!cap) return [];
  const onOutline = (p: readonly number[]) => cap.outline.some(([a, b]) => distanceToSegment(p, a, b) <= OUTLINE_EPS);
  // A CORNER of the cut: an outline vertex where the outline TURNS (two incident segments not parallel). A crossing in the middle
  // of a straight run (a stepped mortise's undrawn inner edge, a seam) is not one, however the union split its spans.
  const atCorner = (p: readonly number[]) => {
    const dirs: number[][] = [];
    for (const [a, b] of cap.outline) {
      const atA = Math.hypot(a[0] - p[0]!, a[1] - p[1]!, a[2] - p[2]!) <= OUTLINE_EPS;
      const atB = !atA && Math.hypot(b[0] - p[0]!, b[1] - p[1]!, b[2] - p[2]!) <= OUTLINE_EPS;
      if (!atA && !atB) continue;
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const n = Math.hypot(d[0]!, d[1]!, d[2]!);
      if (n === 0) continue;
      const e = d.map((v) => v / n);
      if (dirs.some((f) => Math.hypot(f[1]! * e[2]! - f[2]! * e[1]!, f[2]! * e[0]! - f[0]! * e[2]!, f[0]! * e[1]! - f[1]! * e[0]!) > 1e-9)) return true;
      dirs.push(e);
    }
    return false;
  };
  const world = (p: readonly number[]): [number, number, number] => {
    const w = toWorld(board, { length: p[0]!, width: p[1]!, thickness: p[2]! });
    w[k] = s.at;
    return w;
  };
  const owner: BoardSnapPoint['owner'] = { type: 'board', id: board.id };
  const out: BoardSnapPoint[] = [];
  const offer = (at: [number, number, number], kind: 'corner' | 'face-center') => {
    if (lattice.some((q) => close(q.at, at)) || out.some((q) => close(q.at, at))) return;
    out.push({ kind, at, owner });
  };
  const g = partGeometry(board);
  const segments: [readonly number[], readonly number[]][] = [
    ...g.edges.map(([a, b]) => [[a.length, a.width, a.thickness], [b.length, b.width, b.thickness]] as [number[], number[]]),
    ...g.mortises.flatMap(mortiseEdges),
  ];
  // A segment lying IN the plane (the plane on a face, a shoulder, a floor) is skipped: a curved line's facet vertices are its
  // endpoints too, and a SHARP vertex there is also the end of a drawn line that LEAVES the plane (inv 16 draws one only at a
  // sharp vertex), whose own crossing gives the same point (review finding 1; measured: keeping in-plane ends where such a line
  // ends added no point).
  for (const [a, b] of segments) {
    if (Math.abs(a[li]! - u) <= PLANE_EPS && Math.abs(b[li]! - u) <= PLANE_EPS) continue;
    for (const p of crossings(a, b, li, u)) {
      const at = world(p);
      if (atCorner(at)) offer(at, 'corner');
    }
  }
  // A square headless bore cut across its axis, strictly between mouth and bottom (`buildLocalPieces`' own test): its centre
  // on the plane, in air (the hole-centre exception to inv 16), offered only when its ring there is on the cap.
  for (const h of g.holes) {
    if (h.head || tiltedHole(h)) continue;
    const a = DIMENSION_ORDER.indexOf(h.axis);
    if (a !== li) continue;
    const t = h.dir * (u - h.centre[a]!);
    if (t <= 1e-6 || t >= h.depth - 1e-6) continue;
    if (!onOutline(world(holeRing(h, t)[0]!))) continue;
    const c = [h.centre[0]!, h.centre[1]!, h.centre[2]!];
    c[a] = u;
    offer(world(c), 'face-center');
  }
  return out;
}

/**
 * A part's snap points with a section on: `snapPointsFor` and then the cap's own points (cap snaps spec §2). With no section it
 * is `snapPointsFor` exactly. The ONE reader both tools and the store's held-point survival take (invs 24, 51).
 */
export function sectionSnapPointsFor(board: Board, section: Section | null, bandTypes?: readonly BandType[]): BoardSnapPoint[] {
  const lattice = snapPointsFor(board, bandTypes);
  if (!section) return lattice;
  const cap = capOnly(board, section, lattice);
  return cap.length === 0 ? lattice : [...lattice, ...cap];
}
