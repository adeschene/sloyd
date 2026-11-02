import type { AngleCut, Board, CutFrom, Dimension } from './types';
import type { Units } from '../units/length';
import type { V3 } from './angleCuts';
import { keptHalfSpace } from './angleCuts';
import { axisFrame } from './geometry';
import { createBoard } from './document';
import { nextId } from './ids';
import { leanMap } from './lean';
import { fromWorld, toWorld } from './snapPoints';
import { faceCrossing, rungEntryOf } from './legSockets';
import { rungLine } from './stretchers';
import { APRON_NOT_SQUARE, apronEndTooSteep, apronOutOfReach } from './apronText';

/**
 * Aprons (fu 480; aprons spec §3): a plumb, on-edge apron between two upright legs, leaning or not, each end cut on its leg's
 * entry face plane and joined by dowels. Nothing new is stored: the apron is an ordinary on-edge part, unleaned, turned 0
 * (runs along world X) or 90 (along Z), its end cuts ordinary `AngleCut`s (`kind 'miter'`, `face 'length'`, `along` the
 * width; `across` when the leg cants across the apron, schema 25, inv 59). Pure, no → units (its sentences are
 * `apronText.ts`'). This module's first piece is the FRAME (`apronFrame`): the run, the section, the end cuts and the exact
 * length; the dowel bores, the finder and the re-fit build on it.
 */

/** World comparisons (Global Constraints): every number comes through one `partAxis` and the placement, ~1e-15. */
const EPS = 1e-9;

/** The apron's frame (spec §3.1, §3.3): everything about the part but its holes. */
export interface ApronFrame {
  /** The world axis it runs along: X (0) or Z (2). */
  axis: 0 | 2;
  /** Its turn: 0 along X, 90 along Z (posture `on-edge`, unleaned). */
  rotation: 0 | 90;
  /** Its min corner (inv 2). */
  position: Board['position'];
  /** The long-point distance, EXACT (never rounded, spec §3.3). */
  length: number;
  /** Its end cuts, the `min` end's first; none on an end square to the run (an unleaned leg). */
  angleCuts: AngleCut[];
  /** Each end's leg entry face (`rungEntryOf`, toward the other leg), the apron's `min` end first. */
  entries: [{ face: Dimension; from: CutFrom }, { face: Dimension; from: CutFrom }];
  /** The world points where the centre line at `y_m` meets each leg's entry face, the apron's `min` end first. */
  ends: [V3, V3];
  /** Which of the two legs passed (0 the first, 1 the second) is at each end, the apron's `min` end first. */
  legOf: [0 | 1, 0 | 1];
}

const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** The world PRE-lean direction in which dimension `d`'s local coordinate grows (`axisFrame`, inv 44: a reversed axis runs
 *  along the world axis's negative). */
function dirOf(b: Board, d: Dimension): V3 {
  const v: V3 = [0, 0, 0];
  const frame = axisFrame(b);
  const i = frame.findIndex((a) => a.dim === d);
  v[i] = frame[i]!.reversed ? -1 : 1;
  return v;
}

/** `leg`'s `face` / `from` face as a world plane `n·x = c`, `n` its unit OUTWARD normal (the lean composed, R1). On an
 *  unleaned leg `n` is exactly a signed world axis, so a crossing on it is exact (`crossingAt`). */
function facePlane(leg: Board, face: Dimension, from: CutFrom): { n: V3; c: number } {
  const m = leanMap(leg);
  const d = dirOf(leg, face);
  const s = from === 'max' ? 1 : -1;
  const placed: V3 = [s * d[0], s * d[1], s * d[2]];
  const n = m ? m.applyDir(placed) : placed;
  const on = toWorld(leg, { length: 0, width: 0, thickness: 0, [face]: from === 'max' ? leg[face] : 0 });
  return { n: [n[0], n[1], n[2]], c: dot(n, on) };
}

/** Where the line through `q` parallel to world axis `k` crosses the plane `n·x = c`: its coordinate on `k`, solved for
 *  that one coordinate (no running sum, so a plane square to the run gives `c` itself, exactly). */
function crossingAt(pl: { n: V3; c: number }, q: V3, k: 0 | 2): number {
  const o = k === 0 ? 2 : 0;
  return (pl.c - pl.n[1] * q[1] - pl.n[o] * q[o]) / pl.n[k];
}

/** The section's four corner lines (spec §3.1): Y at the apron's bottom and top, the cross coordinate either side of the
 *  centre plane `cc`, each a point (its coordinate on the run axis `k` is ignored). */
function corners(k: 0 | 2, top: number, width: number, cc: number, thickness: number): V3[] {
  const out: V3[] = [];
  for (const y of [top - width, top]) for (const z of [cc - thickness / 2, cc + thickness / 2]) {
    const p: V3 = [0, y, 0];
    p[k === 0 ? 2 : 0] = z;
    out.push(p);
  }
  return out;
}

/** Whether world point `p` lies on the kept side of every one of `leg`'s angle cuts (`keptHalfSpace`; its level end cuts
 *  among them), to 1e-9: a top flush with a levelled top lies ON the plane and reaches. */
function keptByCuts(leg: Board, p: V3): boolean {
  const l = fromWorld(leg, p);
  const x: V3 = [l.length, l.width, l.thickness];
  return leg.angleCuts.every((c) => {
    const h = keptHalfSpace(leg, c);
    return h === null || dot(h.n, x) + h.d >= -EPS;
  });
}

/**
 * The apron's frame between upright legs `legA` and `legB` (spec §3.1, §3.3; Global Constraints), for a top at world Y
 * `o.top`, a section `o.width` (vertical) × `o.thickness` (horizontal) whose centre plane sits `o.offset` along the cross
 * axis from the axis points' midpoint (Add: 0; Fit again: the kept offset):
 * - the run (`rungLine`, the ONE run function) at the mid-height `y_m = top − width/2`;
 * - each end's cut plane IS the leg's entry face plane (`rungEntryOf`, toward the other leg), taken into the apron's own
 *   frame (`fromWorld`): its depths at the four section corners, fitted as a line through the through dimension's CENTRE
 *   along the width and, when the leg cants across the apron, an `across` slope (`levelPlan`'s form); a cut no corner is
 *   deeper than 1e-9 into is no cut (a square end);
 * - the stored `length` the long-point distance and the position the min side's long point, both EXACT.
 * Refusals, in order: out of reach (the axis, `rungLine`), not square (`APRON_NOT_SQUARE`), out of reach again (every
 * corner of each end section must cross the leg's entry face inside its rectangle, `faceCrossing`, AND lie on the kept side
 * of every leg angle cut, `keptHalfSpace`), then an end whose `across` slope passes 1 (`apronEndTooSteep`). `names` name the
 * legs (default their own names). `_units` is the document's: the frame does not depend on it.
 */
export function apronFrame(legA: Board, legB: Board, o: { top: number; width: number; thickness: number; offset: number },
  _units: Units, names: readonly [string, string] = [legA.name, legB.name]): ApronFrame | string {
  const legs = [legA, legB] as const;
  const ym = o.top - o.width / 2;
  const line = rungLine(legA, legB, ym, names, APRON_NOT_SQUARE);
  if (typeof line === 'string') return line;
  const k = line.axis;
  const c = k === 0 ? 2 : 0;
  const cc = line.p0[c] + o.offset;
  const sec = corners(k, o.top, o.width, cc, o.thickness);
  const centre: V3 = [0, ym, 0];
  centre[c] = cc;

  // Leg i's end: the plane, the corners' crossings (run coordinates) and the centre line's.
  const ends = legs.map((leg, i) => {
    const toward: V3 = [0, 0, 0];
    toward[k] = (i === 0 ? line.p1[k] - line.p0[k] : line.p0[k] - line.p1[k]) > 0 ? 1 : -1;
    const entry = rungEntryOf(leg, toward);
    const pl = facePlane(leg, entry.face, entry.from);
    const into: V3 = [0 - toward[0], 0 - toward[1], 0 - toward[2]];
    const at = (q: V3): V3 => { const p: V3 = [q[0], q[1], q[2]]; p[k] = crossingAt(pl, q, k); return p; };
    const reach = sec.every((q) => faceCrossing(leg, q, into, entry.face, entry.from) !== null && keptByCuts(leg, at(q)));
    return { leg, i, entry, toward, reach, corners: reach ? sec.map(at) : [], centre: reach ? at(centre) : centre };
  });
  for (const e of ends) if (!e.reach) return apronOutOfReach(names[e.i]!);

  // The world-min end's long point is its smallest run coordinate, the world-max end's its largest.
  const lowFirst = ends[0]!.toward[k] > 0;
  const [lo, hi] = lowFirst ? [ends[0]!, ends[1]!] : [ends[1]!, ends[0]!];
  const rLo = Math.min(...lo.corners.map((p) => p[k]));
  const rHi = Math.max(...hi.corners.map((p) => p[k]));
  const length = rHi - rLo;
  const position: Board['position'] = [0, o.top - o.width, 0];
  position[k] = rLo;
  position[c] = cc - o.thickness / 2;
  const rotation = k === 0 ? 0 : 90;
  const apron = createBoard({ posture: 'on-edge', rotation, length, width: o.width, thickness: o.thickness, position });

  // Each end in the apron's own frame: which length end it is, and its cut from the four corners' depths.
  const W = o.width;
  const T = o.thickness;
  const local = ends.map((e) => {
    const from: CutFrom = fromWorld(apron, e.centre).length < length / 2 ? 'min' : 'max';
    const depth = { s0t0: 0, s0t1: 0, s1t0: 0, s1t1: 0 };
    for (const p of e.corners) {
      const l = fromWorld(apron, p);
      const d = from === 'min' ? l.length : length - l.length;
      depth[`s${l.width < W / 2 ? 0 : 1}t${l.thickness < T / 2 ? 0 : 1}` as keyof typeof depth] = d;
    }
    return { e, from, depth };
  });
  const cuts: { cut: AngleCut | null; rise: number; i: number }[] = local.map(({ e, from, depth: D }) => {
    const square = Object.values(D).every((d) => Math.abs(d) <= EPS);
    // The depth is affine in the section (a plane): its slope across the thickness, and the centre line's depths.
    const b = ((D.s0t1 - D.s0t0) + (D.s1t1 - D.s1t0)) / (2 * T);
    const d0 = (D.s0t0 + D.s0t1) / 2;
    const d1 = (D.s1t0 + D.s1t1) / 2;
    const across = Math.abs(b) > EPS ? { rise: Math.abs(b), from: (b > 0 ? 'min' : 'max') as CutFrom } : undefined;
    const cut: AngleCut | null = square ? null : {
      id: nextId(), kind: 'miter', face: 'length', from, along: 'width', alongFrom: 'min', points: [[0, d0], [W, d1]],
      ...(across ? { across } : {}),
    };
    return { cut, rise: square ? 0 : Math.abs(b), i: e.i };
  });
  for (const x of cuts) if (x.rise > 1) return apronEndTooSteep(names[x.i]!);

  const order = local[0]!.from === 'min' ? [0, 1] : [1, 0];
  const [m0, m1] = order.map((j) => local[j]!) as [typeof local[0], typeof local[0]];
  return {
    axis: k, rotation, position, length,
    angleCuts: order.map((j) => cuts[j]!.cut).filter((x): x is AngleCut => x !== null),
    entries: [m0.e.entry, m1.e.entry],
    ends: [m0.e.centre, m1.e.centre],
    legOf: [m0.e.i as 0 | 1, m1.e.i as 0 | 1],
  };
}
