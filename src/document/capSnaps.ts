import type { BandType, Board } from './types';
import type { V3 } from './angleCuts';
import { partGeometry } from './bodies';
import { axisFrame, DIMENSION_ORDER, fromWorldOffset } from './geometry';
import { holeRing, tiltedHole } from './holes';
import { drawnBottom, drawnMouth, flushEdge, type MortiseShape } from './mortises';
import { leanMap } from './lean';
import { sectionAxisIndex, sectionCaps, type Section } from './section';
import { glueSeams, seamAcross } from './glueSeams';
import type { Segment } from './cuts';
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
  mouth.forEach((p, i) => { const q = mouth[(i + 1) % mouth.length]!; if (!flushEdge(m, p, q)) out.push([p, q]); });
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

type LocalSnap = { kind: 'corner' | 'edge-mid'; at: V3 };
/** Part-local seam points by the frozen seam array they came from (`glueSeams` caches on geometry, strips and core). */
const SEAM_POINTS = new WeakMap<readonly Segment[], readonly LocalSnap[]>();
const kk = (p: readonly number[]) => p.map((v) => (Math.round(v * 1e9) / 1e9).toFixed(9)).join(',');

/**
 * The seam points of a stored glue-up (seam snaps spec §2, fu 1075), part-local, per seam plane `across = u`: a CORNER where a
 * drawn sharp line (the part's edges, a mortise's drawn edges, as `capOnly` takes them) crosses the plane ON the seam at a TURN of
 * it; a CORNER at an OPEN end (the seam clipped to the core at an end band); an EDGE-MID at the middle of each straight run whose
 * two ends are both offered. A bore's rim and wall offer nothing (facets; inv 16).
 */
function seamLocal(board: Board, seams: readonly Segment[]): readonly LocalSnap[] {
  const hit = SEAM_POINTS.get(seams);
  if (hit) return hit;
  const li = DIMENSION_ORDER.indexOf(seamAcross(board));
  const v = (p: Segment[0]): V3 => [p.length, p.width, p.thickness];
  const byPlane = new Map<string, { u: number; segs: [V3, V3][] }>();
  for (const [a, b] of seams) {
    const [p, q] = [v(a), v(b)];
    const id = (Math.round(p[li]! * 1e9) / 1e9).toFixed(9);
    const g = byPlane.get(id) ?? { u: p[li]!, segs: [] };
    g.segs.push([p, q]);
    byPlane.set(id, g);
  }
  const g = partGeometry(board);
  const sharp: [readonly number[], readonly number[]][] = [
    ...g.edges.map(([a, b]) => [[a.length, a.width, a.thickness], [b.length, b.width, b.thickness]] as [number[], number[]]),
    ...g.mortises.flatMap(mortiseEdges),
  ];
  const out: LocalSnap[] = [];
  const have = new Set<string>();
  const offer = (kind: LocalSnap['kind'], at: V3) => { const k = kk(at); if (!have.has(k)) { have.add(k); out.push({ kind, at }); } };
  for (const { u, segs } of byPlane.values()) {
    // Each vertex's incident segments' unit directions (away from it).
    const at = new Map<string, { p: V3; dirs: V3[]; next: V3[] }>();
    const touch = (p: V3, q: V3) => {
      const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const n = Math.hypot(...d);
      if (n === 0) return;
      const e = at.get(kk(p)) ?? { p, dirs: [], next: [] };
      e.dirs.push([d[0] / n, d[1] / n, d[2] / n]);
      e.next.push(q);
      at.set(kk(p), e);
    };
    for (const [p, q] of segs) { touch(p, q); touch(q, p); }
    const parallel = (e: V3, f: V3) => Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) <= 1e-9;
    const turns = (dirs: readonly V3[]) => dirs.some((e) => dirs.some((f) => !parallel(e, f)));
    // Offered vertices (by the seam vertex's key) and the EXACT point offered for each: a drawn line's crossing, not the slice's
    // vertex, which may sit a void's PRISM_EPS (1e-7) off it (a mortise's floor).
    const offered = new Map<string, V3>();
    const mark = (k: string, p: V3) => { if (!offered.has(k)) { offered.set(k, p); offer('corner', p); } };
    // Open ends.
    for (const [k, { p, dirs }] of at) if (dirs.length === 1) mark(k, p);
    // Drawn sharp lines crossing the plane at a turn of the seam: the seam vertex within OUTLINE_EPS of the crossing (the slice's
    // own corner there).
    const vertices = [...at];
    for (const [a, b] of sharp) {
      if (Math.abs(a[li]! - u) <= PLANE_EPS && Math.abs(b[li]! - u) <= PLANE_EPS) continue;
      for (const p of crossings(a, b, li, u)) {
        const hit = vertices.find(([, e]) => Math.hypot(e.p[0] - p[0], e.p[1] - p[1], e.p[2] - p[2]) <= OUTLINE_EPS);
        if (hit && turns(hit[1].dirs)) mark(hit[0], p);
      }
    }
    // Straight runs: walk from each vertex that is not a straight pass-through (two collinear, opposite segments).
    const through = (dirs: readonly V3[]) => dirs.length === 2 && parallel(dirs[0]!, dirs[1]!);
    const walked = new Set<string>();
    for (const { p, dirs } of at.values()) {
      if (through(dirs)) continue;
      for (const d of dirs) {
        let cur = p, dir = d;
        const seg0 = `${kk(p)}>${kk(dir)}`;
        if (walked.has(seg0)) continue;
        // Follow the run: the next vertex along `dir` is the nearest one reached by a segment from `cur` in that direction.
        for (;;) {
          const next = at.get(kk(cur))!.next.find((q) => { const n = Math.hypot(q[0] - cur[0], q[1] - cur[1], q[2] - cur[2]); return n > 0 && parallel([(q[0] - cur[0]) / n, (q[1] - cur[1]) / n, (q[2] - cur[2]) / n], dir) && (q[0] - cur[0]) * dir[0] + (q[1] - cur[1]) * dir[1] + (q[2] - cur[2]) * dir[2] > 0; });
          if (!next) break;
          cur = next;
          const e = at.get(kk(cur))!;
          if (!through(e.dirs)) break;
        }
        walked.add(seg0);
        walked.add(`${kk(cur)}>${kk([-dir[0], -dir[1], -dir[2]])}`);
        const [e0, e1] = [offered.get(kk(p)), offered.get(kk(cur))];
        if (cur !== p && e0 && e1) offer('edge-mid', [(e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2, (e0[2] + e1[2]) / 2]);
      }
    }
  }
  const frozen = Object.freeze(out);
  SEAM_POINTS.set(seams, frozen);
  return frozen;
}

/** The part's seam points in world inches (`toWorld`, the lean included), but those equal to a point in `known`. */
function seamOnly(board: Board, bandTypes: readonly BandType[] | undefined, known: readonly BoardSnapPoint[]): BoardSnapPoint[] {
  const seams = glueSeams(board, bandTypes ?? []);
  if (seams.length === 0) return [];
  const owner: BoardSnapPoint['owner'] = { type: 'board', id: board.id };
  const out: BoardSnapPoint[] = [];
  for (const { kind, at } of seamLocal(board, seams)) {
    const w = toWorld(board, { length: at[0], width: at[1], thickness: at[2] });
    if (known.some((q) => close(q.at, w)) || out.some((q) => close(q.at, w))) continue;
    out.push({ kind, at: w, owner });
  }
  return out;
}

/**
 * A part's snap points: `snapPointsFor`, then its glue seams' points (seam snaps spec, fu 1075), then with a section on the cap's
 * own points (cap snaps spec §2). With no section and no glue-up it is `snapPointsFor` exactly. The ONE reader both tools and the
 * store's held-point survival take (invs 24, 51).
 */
export function sectionSnapPointsFor(board: Board, section: Section | null, bandTypes?: readonly BandType[]): BoardSnapPoint[] {
  const base = snapPointsFor(board, bandTypes);
  const seam = seamOnly(board, bandTypes, base);
  const lattice = seam.length === 0 ? base : [...base, ...seam];
  if (!section) return lattice;
  const cap = capOnly(board, section, lattice);
  return cap.length === 0 ? lattice : [...lattice, ...cap];
}
