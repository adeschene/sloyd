import type { AngleCut, Board, CutFrom, Dimension, HoleRow, Region } from './types';
import { DIMENSION_ORDER } from './geometry';
import { hasPlugs } from './plugs';
import { clippedRegion } from './cuts';
import { endCutOf, keptHalfSpace, type V3 } from './angleCuts';
import { circleMeetsWaste, deriveCurveKind, jointSpan, localSegments, recessView, rectMeetsWaste, spanOf, squareSpan, uvDims, type CurveKind, type ViewCurve } from './curves';
import { runoutReach } from './runout';
import { camFloorPast, camPartners, camRowIds } from './camBolt';
import { clipSegment } from './hulls';
import { HOLE_EPS, HOLE_SEGMENTS, boardHoles, closingRadius, coneGenerator, camFloorRun, camGroove, camLoop, headsMeet, holeBottom, holeEnvelope, pieceRole, pointCandidate, holeInstances, holePieces, holeRegion, holeRims, holeRing, holeTouchesBox, tiltedHole, type CamGroove, type Hole, type Plane } from './holes';
import { geometryBoard, profileFields, type ProfileKind } from './profiles';
import { builtSwept, sweptWasteMeets, sweptWasteMeetsBox } from './sweep';
import { boreMeetsMortise } from './mortises';
import { boxPinStock } from './boxPins';

/** Fu 449 (tapered sockets spec §4): the smallest radius, in inches, a reamed bore may narrow to at its far end. */
const TAPER_CLOSES = 1 / 64;

export type HoleFaultKind = 'breaks-out' | 'off-flat' | 'meets-hole' | 'meets-mortise' | 'too-deep' | 'too-shallow';
export interface FaultCurve { id: string; kind: CurveKind | null; profile?: ProfileKind }
export interface HoleFault {
  index: number;
  kind: HoleFaultKind;
  /** breaks-out: the face edge it runs past. */
  edge?: { dim: Dimension; side: CutFrom };
  /** breaks-out into a curve's waste: the curve (instead of an edge). `profile` only for an edge profile (R3: a
   *  through-length corner is a Roundover there, not a rounded corner), so a non-profile's fault is unchanged. */
  curve?: FaultCurve;
  /** meets-hole: the hole it meets. */
  other?: { row: string; index: number };
  /** meets-hole, a cam-and-bolt NEAR MISS (fu 599, `camFloorPast`): the bolt's centre line is at or past the cam's floor. `past` the depth the cam
   *  must strictly exceed (inches; every depth in `(past, max]` pairs), `max` the deepest it can be and stay blind (too-deep's bound). Only for the refusal's words. */
  camFloor?: { past: number; max: number };
  /** too-deep on a pointed hole (pointed bottoms spec §5): its note names the point. Absent otherwise. */
  point?: true;
  /** too-deep on a REAMED bore (fu 449, tapered sockets spec §4): the cone closes before its far end (`TAPER_CLOSES`). */
  taper?: true;
}

const idx = (d: Dimension) => DIMENSION_ORDER.indexOf(d);
const inPlane = (h: Hole) => [0, 1, 2].filter((i) => i !== idx(h.axis)) as [number, number];
const span = (h: Hole): [number, number] => {
  const a = h.centre[idx(h.axis)];
  const b = a + h.dir * h.depth;
  return [Math.min(a, b), Math.max(a, b)];
};

/*
 * A TILTED bore's closed forms (angled holes spec §6.3; holes.ts' `Hole`). `m = h.bit`, unnormalised, its face-axis
 * component exactly `dir`, so `L = |m| = 1/cos θ`, `tan θ = hypot(m_u, m_v)` (exact: no division) and `sin θ = tan θ / L`.
 * The bore is the convex hull of its two END CURVES — the mouth, and the exit (through) or the bottom disc (blind) — so a
 * linear function's extreme over the bore is its extreme over those two curves:
 * - a FACE-PARALLEL ring (the mouth; a through exit) is the circle square to the bit slid along it onto the plane: points
 *   `c_t + w − dir·w_a·m`, `w ⊥ b̂`, `|w| ≤ r`. Over it `n·x` spans `n·c_t ± r·|g|` with `g = n − dir·(n·m)·e_a` — `g` is
 *   already square to `b̂` (g·m = dir·g_a + ñ·m̃ = −ñ·m̃ + ñ·m̃ = 0), so `|g|² = |ñ|² + (ñ·m̃)²`, ñ/m̃ the in-plane parts.
 *   For `n = e_i` in the plane: the half-extent `r·√(1 + m_i²)` (r / cos θ along the tilt, r square to it).
 * - the BOTTOM DISC (blind; square to the bit at `c + reach·m`): `n·x` spans `n·c_far ± r·√(|n|² − (n·b̂)²)`; for `e_i`,
 *   the half-extent `r·√(1 − m_i²/L²)` — on the face axis `r·sin θ`.
 * A square bore takes none of this: every function below branches on `tiltedHole` and keeps its square code unchanged.
 */
const tanOf = (h: Hole) => { const [u, v] = inPlane(h); return Math.hypot(h.bit[u]!, h.bit[v]!); };
const lenOf = (h: Hole) => Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
/** The far end curve's centre: `reach` along the bit (the exit ring's, or the bottom disc's). */
const farOf = (h: Hole): V3 => [h.centre[0] + h.reach * h.bit[0], h.centre[1] + h.reach * h.bit[1], h.centre[2] + h.reach * h.bit[2]];
/** min over a face-parallel ring centred `c` of n·x + d (above: `n·c + d − r·|g|`). */
function ringMin(h: Hole, n: V3, d: number, c: V3): number {
  const a = idx(h.axis);
  const nm = n[0] * h.bit[0] + n[1] * h.bit[1] + n[2] * h.bit[2];
  const g: V3 = [n[0], n[1], n[2]];
  g[a] -= h.dir * nm;
  return n[0] * c[0] + n[1] * c[1] + n[2] * c[2] + d - h.radius * Math.hypot(g[0], g[1], g[2]);
}
/** min over the bottom disc of n·x + d (above: `n·c_far + d − r·√(|n|² − (n·b̂)²)`). */
function discMin(h: Hole, n: V3, d: number, c: V3 = farOf(h)): number {
  const L = lenOf(h);
  const nb = (n[0] * h.bit[0] + n[1] * h.bit[1] + n[2] * h.bit[2]) / L;
  return n[0] * c[0] + n[1] * c[1] + n[2] * c[2] + d - h.radius * Math.sqrt(Math.max(0, n[0] ** 2 + n[1] ** 2 + n[2] ** 2 - nb * nb));
}

/**
 * The segment a tilted pair's capsule test runs on (spec §6.3, conservative): the bore lies within `r` of its bit's
 * line, and its points' feet on that line run from `−r·tan θ` (the mouth ellipse's uphill tip: its foot is BEHIND the
 * mouth centre, since a face-parallel ring's feet are `−dir·w_a·L`, `|w_a| ≤ r·sin θ`) to the far centre, plus `r·tan θ`
 * again past a through exit (another face-parallel ring) and nothing past a blind bottom (a disc square to the bit). So
 * the bore lies inside the capsule of radius r about that segment. In parameters on `m`: run back by `r·tan θ / L`.
 * A square bore's segment is exactly its axis, mouth to bottom.
 */
function capsuleOf(h: Hole): [V3, V3] {
  // A point piece or slice starts square to the bit (tilted-point spec §4): no mouth ellipse to run back for.
  const k = tiltedHole(h) && pieceRole(h) !== 'point' ? (h.radius * tanOf(h)) / lenOf(h) : 0;
  const s0 = -k;
  const s1 = h.reach + (h.through ? k : 0);
  const at = (s: number): V3 => [h.centre[0] + s * h.bit[0], h.centre[1] + s * h.bit[1], h.centre[2] + s * h.bit[2]];
  return [at(s0), at(s1)];
}

/** The distance between segments [p0, p1] and [q0, q1], closed form (the clamped closest points; parallel and
 *  degenerate segments handled — a row of bores tilted alike is parallel). */
function segmentDistance(p0: V3, p1: V3, q0: V3, q1: V3): number {
  const sub = (x: V3, y: V3): V3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  const dt = (x: V3, y: V3) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const d1 = sub(p1, p0); const d2 = sub(q1, q0); const r = sub(p0, q0);
  const a = dt(d1, d1); const e = dt(d2, d2); const f = dt(d2, r);
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  let s: number; let t: number;
  if (a <= 1e-24 && e <= 1e-24) { s = 0; t = 0; }
  else if (a <= 1e-24) { s = 0; t = clamp(f / e); }
  else {
    const c = dt(d1, r);
    if (e <= 1e-24) { t = 0; s = clamp(-c / a); }
    else {
      const b = dt(d1, d2);
      const den = a * e - b * b;
      s = den > 1e-24 * a * e ? clamp((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  const cp = [p0[0] + s * d1[0], p0[1] + s * d1[1], p0[2] + s * d1[2]] as V3;
  const cq = [q0[0] + t * d2[0], q0[1] + t * d2[1], q0[2] + t * d2[2]] as V3;
  return Math.hypot(cp[0] - cq[0], cp[1] - cq[1], cp[2] - cq[2]);
}

/** Two cylinders meet (touching is meeting, spec §2.4). Parallel: discs within r1 + r2 and the axial spans overlapping.
 *  Perpendicular (A along a, B along b, c the third): x_a and x_b are independent, so each is taken nearest the other
 *  hole's centre within the spans; the two half-chords on c then must reach. */
function meetsCylinders(A: Hole, B: Hole): boolean {
  // Either bore tilted: the capsule test (spec §6.3, conservative — a pair just clear near an end may be judged meeting).
  if (tiltedHole(A) || tiltedHole(B)) {
    const [p0, p1] = capsuleOf(A);
    const [q0, q1] = capsuleOf(B);
    return segmentDistance(p0, p1, q0, q1) <= A.radius + B.radius + HOLE_EPS;
  }
  const ia = span(A);
  const ib = span(B);
  if (A.axis === B.axis) {
    const [u, v] = inPlane(A);
    return Math.min(ia[1], ib[1]) - Math.max(ia[0], ib[0]) >= -HOLE_EPS
      && Math.hypot(A.centre[u] - B.centre[u], A.centre[v] - B.centre[v]) <= A.radius + B.radius + HOLE_EPS;
  }
  const a = idx(A.axis);
  const b = idx(B.axis);
  const c = 3 - a - b;
  const ja = [Math.max(ia[0], B.centre[a] - B.radius), Math.min(ia[1], B.centre[a] + B.radius)] as const;
  const jb = [Math.max(ib[0], A.centre[b] - A.radius), Math.min(ib[1], A.centre[b] + A.radius)] as const;
  if (ja[0] > ja[1] + HOLE_EPS || jb[0] > jb[1] + HOLE_EPS) return false;
  const da = Math.max(0, ja[0] - B.centre[a], B.centre[a] - ja[1]);
  const db = Math.max(0, jb[0] - A.centre[b], A.centre[b] - jb[1]);
  const hA = Math.sqrt(Math.max(0, A.radius ** 2 - db ** 2));
  const hB = Math.sqrt(Math.max(0, B.radius ** 2 - da ** 2));
  return Math.abs(A.centre[c] - B.centre[c]) <= hA + hB + HOLE_EPS;
}

/** Two holes meet when any envelope piece of one meets any of the other (counterbores spec §6.3): a head counts only over
 *  its own span. A headless hole's envelope is itself, so this is `meetsCylinders` exactly. */
function meets(A: Hole, B: Hole, ea: CutEntry | null | undefined, eb: CutEntry | null | undefined, env: (h: Hole) => readonly Hole[], box?: (h: Hole) => Box): boolean {
  const wa = woodEntry(A, ea);
  const wb = woodEntry(B, eb);
  if (wa || wb) return woodMeets(A, B, wa, wb, env);
  if (box && !boxesTouch(box(A), box(B))) return false;
  const envB = env(B);
  return env(A).some((a) => envB.some((b) => meetsCylinders(a, b)));
}
/** A hole's broad-phase box (fu 1080): every envelope piece's capsule (`capsuleOf`, any tilt) grown by its radius, so a
 *  pair whose boxes do not touch cannot meet by `meetsCylinders` (each of its tests stays inside these boxes). */
type Box = readonly [V3, V3];
function envelopeBox(pieces: readonly Hole[]): Box {
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of pieces) for (const q of capsuleOf(p)) for (let i = 0; i < 3; i += 1) {
    lo[i] = Math.min(lo[i]!, q[i]! - p.radius); hi[i] = Math.max(hi[i]!, q[i]! + p.radius);
  }
  return [lo, hi];
}
const boxesTouch = (a: Box, b: Box) => [0, 1, 2].every((i) => a[0][i]! <= b[1][i]! + HOLE_EPS && b[0][i]! <= a[1][i]! + HOLE_EPS);
/** meets-hole with a tilted entering bore on either side (spec §4): its capsule is its wood piece's (`woodPiece`, from axial
 *  `run − spread`, never the air run from the stored mouth); the other hole's pieces keep theirs (`capsuleOf`). CONSERVATIVE. */
function woodMeets(A: Hole, B: Hole, ea: CutEntry | null, eb: CutEntry | null, env: (h: Hole) => readonly Hole[]): boolean {
  const caps = (h: Hole, e: CutEntry | null): { c: [V3, V3]; r: number }[] =>
    e ? [{ c: woodPiece(h, e).capsule, r: h.radius }] : env(h).map((p) => ({ c: capsuleOf(p), r: p.radius }));
  const cb = caps(B, eb);
  return caps(A, ea).some((a) => cb.some((b) => segmentDistance(a.c[0], a.c[1], b.c[0], b.c[1]) <= a.r + b.r + HOLE_EPS));
}

/** What the per-hole stock checks read off the board, computed once per board: every rectangular cut's region (a
 *  degenerate one dropped) and every angle cut's kept half-space, each carrying the cut it came from (`cut`), so a bore
 *  entering through an end cut's face (`cutEntry`) can be told from one that runs into it. */
export interface StockPlane { n: V3; d: number; cut: Pick<AngleCut, 'id' | 'kind' | 'face' | 'from'> }
export interface StockChecks {
  regions: ReturnType<typeof clippedRegion>[];
  planes: StockPlane[];
  /** Each end's END MITER id (`endCutOf`: the one length-face cut there that removes stock, a miter), else null — the cut a
   *  TILTED bore enters through (`tiltedEntryOf`; a cut that removes nothing is no end cut). */
  endCuts: Record<CutFrom, string | null>;
}
export function stockChecks(board: Board): StockChecks {
  board = geometryBoard(board);
  return {
    regions: board.cuts.map((c) => clippedRegion(board, c)).filter((r) => DIMENSION_ORDER.every((d) => r[d][1] - r[d][0] > HOLE_EPS)),
    planes: board.angleCuts.flatMap((c) => {
      const h = keptHalfSpace(board, c);
      return h ? [{ n: h.n, d: h.d, cut: { id: c.id, kind: c.kind, face: c.face, from: c.from } }] : [];
    }),
    endCuts: { min: endMiterId(board, 'min'), max: endMiterId(board, 'max') },
  };
}

const endMiterId = (board: Board, end: CutFrom): string | null => {
  const c = board.angleCuts.length > 0 ? endCutOf(board, end) : null;
  return c && c !== 'other' ? c.id : null;
};

/**
 * A bore ENTERING THROUGH AN END CUT'S FACE (aprons spec §3.4): the end miter's id, its kept half-space (`n·x + d ≥ 0`,
 * board-local, as `keptHalfSpace`) and `run`, the axial distance from the stock end (the stored mouth) to where the bore's
 * AXIS crosses the plane. The bore's run up to the plane is air: `offFlat` skips that one cut; the wood begins on the plane.
 */
export interface CutEntry { cut: string; n: V3; d: number; run: number }

/**
 * The entry, or null. A SQUARE bore: non-null exactly when `h` is headless and blind on the `length` face, its end's END
 * MITER (`endCuts`, the cut a tilted bore enters through too) has its removed side reached by the bore (`squareReaches`), that
 * cut is an end miter at the bore's own end (`kind 'miter'`, `face 'length'`, `from` the bore's `from`) — a bevel or chamfer
 * beside it reached as well no longer disqualifies it (fu 828: off-flat judges every other plane over the bore's WOOD piece,
 * `squareEntryOffFlat`) — and EVERY generator line crosses its plane strictly inside
 * `(0, depth)`. Closed form: along the axis `n·x + d` is `f0 + dir·n_a·t` (f0 at the mouth centre), so the axis crosses at
 * `run = −f0 / (dir·n_a)` and a generator `w` off it (`|w| ≤ r`, in-plane) at `run − n·w / (dir·n_a)`: over the mouth
 * disc `run ± r·hypot(n_u, n_v) / (dir·n_a)`, both in `(HOLE_EPS, depth − HOLE_EPS)`. `dir·n_a > 0` (the waste at the
 * mouth, the wood below it) is required. No flag: the shape is recognised from the stored row and cut. A TILTED bore takes
 * its own branch (`tiltedEntryOf`, dowelled miters spec §3.1; the square path above is untouched). ONLY a SINGLE-HOLE row's bore enters (controller ruling, Task 1 review): a row's
 * holes share one stored depth but their runs through the waste differ, so no one depth from the cut face is true of a
 * row of several; such a row stays off-flat exactly as before. The row is looked up on `board` by the hole's `row` id
 * (`singleRow`); a hole whose row is not on the board never enters.
 */
export function cutEntry(board: Board, h: Hole): CutEntry | null {
  if (!entryCandidate(h) || board.angleCuts.length === 0) return null;
  return entryOf(stockChecks(board), h, singleRow(board, h));
}
/** Headless and blind on the `length` face, square or tilted (a tilted one takes `tiltedEntryOf`). */
const entryCandidate = (h: Hole) => !h.head && !h.through && h.axis === 'length';
/** The hole's row is on the board and has one hole. */
const singleRow = (board: Pick<Board, 'holes'>, h: Hole) => board.holes.find((r) => r.id === h.row)?.count === 1;
function entryOf({ planes, endCuts }: StockChecks, h: Hole, single: boolean): CutEntry | null {
  if (!single || !entryCandidate(h)) return null;
  if (tiltedHole(h)) return tiltedEntryOf(planes, endCuts, h);
  // Fu 828: the entered cut is THE end miter at the bore's own end (`endCuts`, as the tilted branch), so another plane reached
  // by the air run (a taper near the end) no longer disqualifies entry; every other plane is judged by off-flat over the bore's
  // WOOD piece (`squareEntryOffFlat`). An end with no single end miter (`endCutOf`'s 'other': a second length-face cut there)
  // keeps the old rule, exactly ONE plane reached. So every bore that entered before enters with the same entry: its one
  // reached plane was its end's miter, which is `endCuts`' when that is set, and the fallback's otherwise.
  const id = endCuts[h.dir === 1 ? 'min' : 'max'];
  let p = id === null ? undefined : planes.find((q) => q.cut.id === id);
  if (id === null) {
    const reached = planes.filter((q) => squareReaches(q, h));
    p = reached.length === 1 ? reached[0] : undefined;
  }
  if (!p || !squareReaches(p, h)) return null;
  if (p.cut.kind !== 'miter' || p.cut.face !== 'length' || p.cut.from !== (h.dir === 1 ? 'min' : 'max')) return null;
  const [u, v] = inPlane(h);
  const na = h.dir * p.n[idx(h.axis)]!;
  if (!(na > HOLE_EPS)) return null;
  const f0 = p.n[0] * h.centre[0] + p.n[1] * h.centre[1] + p.n[2] * h.centre[2] + p.d;
  const run = -f0 / na;
  const spread = (h.radius * Math.hypot(p.n[u]!, p.n[v]!)) / na;
  if (!(run - spread > HOLE_EPS && run + spread < h.depth - HOLE_EPS)) return null;
  return { cut: p.cut.id, n: [p.n[0], p.n[1], p.n[2]], d: p.d, run };
}

/**
 * A TILTED bore entering through its end's miter (dowelled miters spec §3.1, C10): its own recogniser, never the square
 * branch's "exactly one plane reached" count — a tilted bore's stored mouth often overhangs into air past an edge, where a
 * chamfer or bevel would be "reached" by the air run alone. So:
 * - the entered cut is THE end miter at the bore's own end (`endCutOf`, read once in `stockChecks`: the one length-face cut
 *   there that removes stock, a miter; one that removes nothing is not counted); any other plane is no reason to refuse
 *   entry (the fault rules judge it);
 * - into the wood: `n·bit > HOLE_EPS`, `bit` unnormalised (face component ±1, so a parameter along it is AXIAL);
 * - along the axis `n·x + d = f0 + t·(n·bit)`: the axis crosses at `run = −f0 / (n·bit)` (axial), and a generator offset
 *   `w ⟂ b̂`, `|w| ≤ r`, at `run − n·w / (n·bit)`, so over the disc at `run ± r·‖n − (n·b̂)·b̂‖ / (n·bit)`; both strictly inside
 *   `(HOLE_EPS, reach − HOLE_EPS)`, `reach` the axial reach. The NORM form, never `r·√(1 − (n·b̂)²)`: a dowel square to the
 *   miter face has `n·b̂` = 0.9999999999999999 in floats, and the root form's 1.3e-9 spread is above HOLE_EPS.
 */
function tiltedEntryOf(planes: StockPlane[], endCuts: StockChecks['endCuts'], h: Hole): CutEntry | null {
  const id = endCuts[h.dir === 1 ? 'min' : 'max'];
  const p = id === null ? undefined : planes.find((q) => q.cut.id === id);
  if (!p) return null;
  const nb = p.n[0] * h.bit[0] + p.n[1] * h.bit[1] + p.n[2] * h.bit[2];
  if (!(nb > HOLE_EPS)) return null;
  // n − (n·b̂)·b̂ with b̂ = bit/L: n − (n·bit)·bit/L².
  const L2 = h.bit[0] ** 2 + h.bit[1] ** 2 + h.bit[2] ** 2;
  const g = [0, 1, 2].map((i) => p.n[i]! - (nb * h.bit[i]!) / L2);
  const spread = (h.radius * Math.hypot(g[0]!, g[1]!, g[2]!)) / nb;
  const f0 = p.n[0] * h.centre[0] + p.n[1] * h.centre[1] + p.n[2] * h.centre[2] + p.d;
  const run = -f0 / nb;
  if (!(run - spread > HOLE_EPS && run + spread < h.reach - HOLE_EPS)) return null;
  return { cut: p.cut.id, n: [p.n[0], p.n[1], p.n[2]], d: p.d, run };
}

/**
 * A TILTED entering bore's WOOD PIECE `P` (dowelled miters spec §4): the cylinder from the miter plane's crossing curve `E` to
 * the bottom disc `D` — what every fault rule judges on such a bore; the stored mouth (in the miter's waste, often off the stock
 * face, §3.2) is never read as wood. A linear function's extreme over `P` is over `E ∪ D` (convexity):
 * - `ec`: E's centre, `c + run·bit` (on the plane).
 * - `extent(g)`: E's half-extent along `g` (any length; linear in g). E's points are `ec + w − ((n·w)/(n·b̂))·b̂` over
 *   `w ⟂ b̂`, `|w| ≤ r`, so `g·(x − ec) = w·h` with `h = g − n·(g·b̂)/(n·b̂)`, and the half-extent is `r·|h − (h·b̂)·b̂|`. Exact.
 *   (h·b̂ is 0 by construction; the projection is kept as the spec states it, harmless in floats.)
 * - `discExtent(i)`: D's half-extent on axis i, `r·√(1 − b̂_i²)` (today's tilted bottom-disc form).
 * - `box`: `E ∪ D`'s axis-aligned box (exact for P).
 * - `capsule`: the axis segment from axial `run − spread` (§3.1's half-range: the nearest generator's crossing) to the far
 *   centre; every point of P is within `r` of it (a point of P is `c + t·bit + w`, `t` past its generator's crossing), so the
 *   capsule of radius r contains P. CONSERVATIVE.
 */
interface WoodPiece { ec: V3; extent(g: V3): number; box: { lo: V3; hi: V3 }; capsule: [V3, V3] }
function woodPiece(h: Hole, e: CutEntry): WoodPiece {
  const L = lenOf(h);
  const b: V3 = [h.bit[0] / L, h.bit[1] / L, h.bit[2] / L];
  const n = e.n;
  const nb = n[0] * b[0] + n[1] * b[1] + n[2] * b[2];
  const at = (t: number): V3 => [h.centre[0] + t * h.bit[0], h.centre[1] + t * h.bit[1], h.centre[2] + t * h.bit[2]];
  const ec = at(e.run);
  const extent = (g: V3): number => {
    const k = (g[0] * b[0] + g[1] * b[1] + g[2] * b[2]) / nb;
    const hv: V3 = [g[0] - k * n[0], g[1] - k * n[1], g[2] - k * n[2]];
    const hb = hv[0] * b[0] + hv[1] * b[1] + hv[2] * b[2];
    return h.radius * Math.hypot(hv[0] - hb * b[0], hv[1] - hb * b[1], hv[2] - hb * b[2]);
  };
  const far = farOf(h);
  const lo: V3 = [0, 0, 0]; const hi: V3 = [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    const g: V3 = [0, 0, 0]; g[i] = 1;
    const eh = extent(g);
    const dh = h.radius * Math.sqrt(Math.max(0, 1 - b[i]! * b[i]!));
    lo[i] = Math.min(ec[i]! - eh, far[i]! - dh);
    hi[i] = Math.max(ec[i]! + eh, far[i]! + dh);
  }
  // §3.1's spread, the norm form: r·‖n − (n·b̂)·b̂‖ / (n·bit), axial.
  const spread = (h.radius * Math.hypot(n[0] - nb * b[0], n[1] - nb * b[1], n[2] - nb * b[2])) / (nb * L);
  return { ec, extent, box: { lo, hi }, capsule: [at(e.run - spread), far] };
}
/** The tilted entering bore's entry, or null — the ONE gate of every wood-piece branch below (a square entering bore keeps
 *  today's `skip` path; a tilted non-entering bore today's tilted rules). */
const woodEntry = (h: Hole, e: CutEntry | null | undefined): CutEntry | null => (e && tiltedHole(h) ? e : null);

/** breaks-out on the wood piece (spec §4): P inside the stock box on ALL THREE axes (E's and D's extents), tangent allowed.
 *  Exact. The in-plane axes are judged first (an edge), then the face axis (the far end). */
function woodBreaksOut(board: Board, h: Hole, p: WoodPiece): { dim: Dimension; side: CutFrom } | null {
  for (const i of [...inPlane(h), idx(h.axis)]) {
    const d = DIMENSION_ORDER[i]!;
    if (p.box.lo[i]! < -HOLE_EPS) return { dim: d, side: 'min' };
    if (p.box.hi[i]! > board[d] + HOLE_EPS) return { dim: d, side: 'max' };
  }
  return null;
}

/** off-flat on the wood piece (spec §4): the entered cut skipped; every other angle cut's plane by the minimum over E ∪ D
 *  (exact: `n·ec + d − extent(n)` over E, `discMin` over D); a rectangular cut by P's box touching its region, closed
 *  (CONSERVATIVE, as `tiltedOffFlat`). */
function woodOffFlat({ regions, planes }: Pick<StockChecks, 'regions' | 'planes'>, h: Hole, e: CutEntry, p: WoodPiece): boolean {
  const { lo, hi } = p.box;
  if (regions.some((r) => DIMENSION_ORDER.every((d, i) => lo[i]! <= r[d][1] + HOLE_EPS && hi[i]! >= r[d][0] - HOLE_EPS))) return true;
  return planes.some((q) => q.cut.id !== e.cut
    && Math.min(q.n[0] * p.ec[0] + q.n[1] * p.ec[1] + q.n[2] * p.ec[2] + q.d - p.extent(q.n), discMin(h, q.n, q.d)) < -HOLE_EPS);
}

/** The axial offset of the drawn mouth along the axis (aprons spec §3.4): `run` for a bore entering through an end cut's
 *  face, 0 for every other hole (its mouth is the stock face). */
export const cutMouthT = (board: Board, h: Hole): number => cutEntry(board, h)?.run ?? 0;

/** A board-local point slid ALONG the bore's axis onto the cut's plane: the one move that takes a mouth-ring point (or a
 *  wall generator's start) from the stock end to the cut face. A TILTED bore's slides along its BIT (dowelled miters spec
 *  §5): `q = p + s·bit`, `s = −(n·p + d)/(n·bit)`, so a point on the cylinder stays on it. The square branch keeps
 *  `q[a] += dir·s` byte for byte (G4). A REAMED bore's slides along its generator (fu 1099 (e)). */
export function slideToCut(e: CutEntry, h: Hole, p: readonly number[]): V3 {
  // A REAMED bore (fu 1099 (e), reamed-entry spec §2) slides along its generator through `p` (`coneGenerator`), square or
  // tilted, so a point on the cone stays on it, as the mesh cuts it; a point on the axis slides along the bit.
  if (h.taper !== undefined) {
    const g = coneGenerator(h, p);
    const s = -(e.n[0] * p[0]! + e.n[1] * p[1]! + e.n[2] * p[2]! + e.d) / (e.n[0] * g[0] + e.n[1] * g[1] + e.n[2] * g[2]);
    return [p[0]! + s * g[0], p[1]! + s * g[1], p[2]! + s * g[2]];
  }
  if (tiltedHole(h)) {
    const s = -(e.n[0] * p[0]! + e.n[1] * p[1]! + e.n[2] * p[2]! + e.d) / (e.n[0] * h.bit[0] + e.n[1] * h.bit[1] + e.n[2] * h.bit[2]);
    return [p[0]! + s * h.bit[0], p[1]! + s * h.bit[1], p[2]! + s * h.bit[2]];
  }
  const a = idx(h.axis);
  const s = -(e.n[0] * p[0]! + e.n[1] * p[1]! + e.n[2] * p[2]! + e.d) / (h.dir * e.n[a]!);
  const q: V3 = [p[0]!, p[1]!, p[2]!];
  q[a] += h.dir * s;
  return q;
}

/** A hole's rim segments for the edge lines (`holeRims`), the entering bore's mouth ring on the cut plane. A TILTED
 *  entering bore's far loop is its bottom disc square to the bit (`holeBottom`, as `holeRims`): an entering bore is blind.
 *  `checks`: the board's stockChecks, when the caller has built them (BoardMesh, once per rebuild). */
export function cutHoleRims(board: Board, h: Hole, checks?: StockChecks): [V3, V3][] {
  // A round tenon's pin (fu 1099 (d), builder check Q6): its flat mouth rings would float off the round surface; no rim (inv 16).
  if (h.roundMouths) return [];
  const e = cutEntry(board, h);
  if (!e) {
    // Fu 1085 (plug-drawn spec §3): a PLUGGED counterbore is drawn filled, so its STEP ring (the head's far ring, the exit's step
    // ring) is no crease; its mouth ring and the bore's rings stay. Each is the very ring `holeRims` builds (`holeRing` at the same
    // depth), withheld by its points. Judged only when a row is plugged: every other hole is `holeRims` itself.
    const ends = h.head && hasPlugs(board) ? pluggedEnds(board, h, checks) : null;
    if (ends && (ends.head || ends.exit)) {
      const ps = holePieces(h);
      const key = (r: readonly V3[]) => r.map((p) => p.join(',')).join(';');
      const gone = new Set<string>();
      for (const [on, role] of [[ends.head, 'head'], [ends.exit, 'exit']] as const) {
        const p = on ? ps.find((q) => pieceRole(q) === role) : undefined;
        if (p) gone.add(key(holeRing(p, Math.min(p.depth, h.depth))));
      }
      const rings = holeRims(h);
      const out: [V3, V3][] = [];
      for (let i = 0; i < rings.length; i += HOLE_SEGMENTS) {
        const ring = rings.slice(i, i + HOLE_SEGMENTS);
        if (!gone.has(key(ring.map(([a]) => a)))) out.push(...ring);
      }
      return out;
    }
    // Open holes spec §5 (fu 331): an open notch's rims clipped to the stock (no arc in air), and its side-face lines.
    const edge = openNotch(board, h);
    // A pin crossing its socket or mortise (fu 1122, pin crossings spec D4): each loop is a drawn rim too (inv 16), closed.
    if (!edge && h.crossing) {
      const closed = (r: readonly V3[]) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as [V3, V3]);
      return [...holeRims(h), ...closed(h.crossing.entry), ...closed(h.crossing.exit)];
    }
    if (!edge) return holeRims(h);
    const box = boxPlanes(board);
    return [...holeRims(h).flatMap(([a, b]) => { const c = clipSegment(box, a, b); return c ? [c] : []; }), ...notchLines(board, h, edge)];
  }
  const loop = (r: V3[]) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as [V3, V3]);
  return [...loop(holeRing(h, 0).map((p) => slideToCut(e, h, p))), ...loop(tiltedHole(h) ? holeBottom(h) : holeRing(h, h.depth))];
}

/** A planar cap of a hole's void: a closed CONVEX ring (fanned), or an ANNULUS between `outer` and the index-aligned `inner`
 *  (fu 830); or a planar SIMPLE `polygon`, not necessarily convex, triangulated in its plane (a cam's floor notched by its
 *  bolt's groove, fu 599). */
type VoidCap = { outer: readonly V3[]; inner?: readonly V3[]; polygon?: undefined } | { polygon: readonly V3[]; outer?: undefined; inner?: undefined };
/** One convex piece of a hole's void: its wall between two index-aligned rings, and its caps (fu 830). `open`: the rings are
 *  OPEN polylines, so the wall has no quad from the last vertices back to the first (that quad is where the piece opens into
 *  another void: a dipping bolt's pieces at the cam's floor plane, fu 599). */
export interface VoidPiece { walls: readonly [readonly V3[], readonly V3[]]; caps: readonly VoidCap[]; open?: true }

/**
 * A hole's VOID as convex pieces (X-ray hole voids, fu 830), from the SAME ring helpers the rims (`cutHoleRims`) and the real
 * bore walls (`holeMesh`) use, never re-derived: every rim loop is one of its rings. Each piece is CLOSED but where it opens
 * into another void: a counterbore's step is an ANNULUS (head ring to bore ring, no disc across the bore) and its bore piece
 * has no mouth cap; a countersink's cone meets its bore with no cap; a cam BOLT's far end opens into the cam (no far cap);
 * a far-side counterbore's (fu 572) bore has no far cap, opening into the exit piece, whose step is the ANNULUS (exit ring
 * to the bore's far ring) and whose mouth is capped on the far face. An entering bore's mouth is slid onto the cut face, as its rim is.
 *
 * A cam pair touching or dipping into the cam's floor (fu 599, spec §5.5) takes every point from `camGroove`, the far run
 * from `camFloorRun` (the rims'). Touching: the bolt runs to the groove's closed loop (P in place of the extreme generator's
 * loop vertex); the cam's floor cap is the far ring with P in it (still on the circle, so convex: fanned); its wall stays
 * the n-gon prism's. Dipping: the CAM is one piece, its floor cap the `polygon` run P … P closed through the notch
 * (P → its Q → the other Q → the other P), so no cap covers the window. The BOLT is two pieces split by the floor plane,
 * both `open` there: above, mouth `[M₁, …, M₂]` to the groove's open loop `[P₁, …, P₂]` (the not-below generators, walked
 * as the loop is, a crossing ON a generator (R6) standing in for it), its far end open into the cam; under, the groove,
 * mouth `[M₁, below…, M₂]` to bottom `[Q₁, below…, Q₂]`, both capped. The mouth is SPLIT at M₁, M₂ (the mesh keeps each
 * crossing facet whole, R9, but one piece across the floor would not be convex), so the two mouth chords the floor
 * crosses are the only rim segments that are not void edges: each is two (through its M).
 *
 * An open notch (fu 1098 (e)) is one piece cut back to the stock and closed on its edge's plane (`notchVoid`).
 */
export function holeVoid(board: Board, h: Hole, checks?: StockChecks): readonly VoidPiece[] {
  const e = cutEntry(board, h);
  if (e) {
    const mouth = holeRing(h, 0).map((p) => slideToCut(e, h, p));
    const far = tiltedHole(h) ? holeBottom(h) : holeRing(h, h.depth);
    return [{ walls: [mouth, far], caps: [{ outer: mouth }, { outer: far }] }];
  }
  // Pointed bottoms spec §7: a pointed hole's void ends in its cone, a piece from the bore's far ring to the apex (the far
  // ring repeated as the apex: the wall's quads fold to triangles), opening into the bore with no cap between them.
  const pt = h.point !== undefined ? holePieces(h).find((p) => pieceRole(p) === 'point')! : null;
  // A brad point's spur (brad-point spec §7) starts on its own ring: the floor between is a capped annulus.
  const spur = h.pointRadius !== undefined && pt ? holeRing(pt, 0) : null;
  const coneVoid = (base: V3[]): VoidPiece => ({ walls: [spur ?? base, holeRing(pt!, pt!.depth)], caps: spur ? [{ outer: base, inner: spur }] : [] });
  if (h.head) {
    const ps = holePieces(h);
    const head = ps.find((p) => pieceRole(p) === 'head')!;
    const bore = ps.find((p) => pieceRole(p) === 'bore')!;
    const exit = ps.find((p) => pieceRole(p) === 'exit');
    const mouth = holeRing(head, 0);
    const step = holeRing(head, head.depth);
    const bored = bore.depth > HOLE_EPS;
    // Fu 572 (far-side counterbore spec §7): the exit piece mirrors the head at the far face, its mouth capped on that face.
    const exitMouth = exit ? holeRing(exit, 0) : null;
    const exitStep = exit ? holeRing(exit, exit.depth) : null;
    const meet = headsMeet(h);
    if (meet) {
      // Heads that meet (fu 1091, heads-meet spec §3; a kept too-deep fault, so `drawsVoid` never asks today): the union,
      // `near` then `far`, each capped on its own face; at the junction they open into each other, the step (when the radii
      // differ) an ANNULUS capping the wider piece. A piece that reaches both faces (the other has no length) caps both.
      const { near, far } = meet;
      if (!near || !far) {
        const p = (near ?? far)!;
        const a = holeRing(p, 0), b = holeRing(p, p.depth);
        return [{ walls: [a, b], caps: [{ outer: a }, { outer: b }] }];
      }
      const nearEnd = holeRing(near, near.depth);
      const farEnd = holeRing(far, far.depth);
      const entry = holeRing(near, 0);
      const exitFace = holeRing(far, 0);
      return [
        { walls: [entry, nearEnd], caps: [{ outer: entry }, ...(meet.step?.toward === 'entry' ? [{ outer: nearEnd, inner: farEnd }] : [])] },
        { walls: [exitFace, farEnd], caps: [{ outer: exitFace }, ...(meet.step?.toward === 'exit' ? [{ outer: farEnd, inner: nearEnd }] : [])] },
      ];
    }
    if (!bored) {
      // A through head that outruns the part (a kept too-deep fault; an exit row here is heads that meet, above): the head
      // alone, closed.
      return [{ walls: [mouth, step], caps: [{ outer: mouth }, { outer: step }] }];
    }
    const boreMouth = holeRing(bore, 0);
    const boreFar = holeRing(bore, bore.depth);
    const headCaps: VoidCap[] = head.tip !== undefined ? [{ outer: mouth }] : [{ outer: mouth }, { outer: step, inner: boreMouth }];
    // Fu 1085 (plug-drawn spec §5): a PLUGGED counterbore is solid wood, no void: its piece is omitted and the bore's mouth (or
    // far end, past a plugged exit) is a disc, not an annulus. Unplugged rows build exactly the pieces below.
    const pl = pluggedEnds(board, h, checks);
    const headPieces: VoidPiece[] = pl.head ? [] : [{ walls: [mouth, step], caps: headCaps }];
    const mouthCap: VoidCap[] = pl.head ? [{ outer: boreMouth }] : [];
    if (pt) return [...headPieces, { walls: [boreMouth, boreFar], caps: mouthCap }, coneVoid(boreFar)];
    // With an exit the bore opens into it: its far ring is the exit step's inner ring, an ANNULUS (R₂ to r), never a disc.
    // Index-aligned: both rings' vertex k sit at one angle (frameOf reads the axis, not dir).
    if (exit && !pl.exit) {
      return [...headPieces, { walls: [boreMouth, boreFar], caps: mouthCap },
        { walls: [exitMouth!, exitStep!], caps: [{ outer: exitMouth! }, { outer: exitStep!, inner: boreFar }] }];
    }
    return [...headPieces, { walls: [boreMouth, boreFar], caps: [...mouthCap, { outer: boreFar }] }];
  }
  // An open notch (fu 1098 (e)): its one piece cut back to the stock at the edge it opens through, closed on that plane.
  const notch = openNotch(board, h);
  if (notch) return [notchVoid(board, h, notch)];
  const mouth = holeRing(h, 0);
  const groove = h.mate ? camGroove(h) : null;
  if (groove) return camGrooveVoid(h, mouth, groove);
  if (h.mate?.role === 'cam') return [{ walls: [mouth, camLoop(h)], caps: [{ outer: mouth }] }];
  // A pin crossing its socket or mortise (fu 1122, spec D5): its wood pieces, each OPEN at its loop into the cavity's void (the
  // cam bolt's rule); a pin is square and plain, so its far ring is `depth` in, capped as a plain bore's.
  if (h.crossing) {
    const far = holeRing(h, h.depth);
    return [{ walls: [mouth, h.crossing.entry], caps: [{ outer: mouth }] }, { walls: [h.crossing.exit, far], caps: [{ outer: far }] }];
  }
  const far = !tiltedHole(h) ? holeRing(h, h.depth) : h.through ? holeRing(h, h.reach) : holeBottom(h);
  if (pt) return [{ walls: [mouth, far], caps: [{ outer: mouth }] }, coneVoid(far)];
  return [{ walls: [mouth, far], caps: [{ outer: mouth }, { outer: far }] }];
}

/**
 * An open notch's void (fu 1098 (e)): the bore's piece cut back to the stock at the edge it opens through (`openNotch`). Its
 * mouth and far rings become the kept ARCS, each from the crossing where it enters the stock to the one where it leaves (the
 * crossings `notchLines` draws), and the piece is CLOSED across those chords by the walls' wrap-around quad, a face on the
 * edge's plane where the void meets the air (the ghost draws only back faces: open there, it lost part of itself from some
 * angles, the user's eye 2026-12-16). Both caps are kept (each arc closed by its chord: convex, fanned). An open notch is untilted, so the far ring is the mouth's
 * translate along the axis, which lies in the edge's plane: both arcs keep the same vertices, index-aligned. A ring vertex ON
 * the plane (within HOLE_EPS, as `crossedEdges`) is kept and takes no crossing beside it.
 */
function notchVoid(board: Board, h: Hole, edge: { dim: Dimension; side: CutFrom }): VoidPiece {
  const i = DIMENSION_ORDER.indexOf(edge.dim);
  const at = edge.side === 'min' ? 0 : board[edge.dim];
  const inside = (p: V3) => (edge.side === 'min' ? p[i]! - at : at - p[i]!);
  // Within HOLE_EPS of the plane a vertex is ON it (as `crossedEdges` judges): kept, no crossing beside it.
  const kept = (p: V3) => inside(p) > -HOLE_EPS;
  const on = (p: V3) => Math.abs(inside(p)) <= HOLE_EPS;
  const arc = (ring: V3[]): V3[] => {
    const n = ring.length;
    const s = ring.findIndex((p, k) => kept(p) && !kept(ring[(k + n - 1) % n]!));
    const cross = (p: V3, q: V3): V3 => {
      const sp = inside(p), sq = inside(q);
      const t = sp / (sp - sq);
      const x: V3 = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])];
      x[i] = at;
      return x;
    };
    const first = ring[s]!;
    const out: V3[] = on(first) ? [] : [cross(ring[(s + n - 1) % n]!, first)];
    let k = s;
    while (kept(ring[k]!)) { out.push(ring[k]!); k = (k + 1) % n; }
    const last = ring[(k + n - 1) % n]!;
    if (!on(last)) out.push(cross(last, ring[k]!));
    return out;
  };
  const mouth = arc(holeRing(h, 0));
  const far = arc(holeRing(h, h.depth));
  // CLOSED: the walls' wrap-around quad (mouth's ends to far's ends) is the face on the edge plane, where the notch meets the
  // air. The ghost draws only BACK faces, so an open side dropped part of it from some angles (the user's eye, 2026-12-16).
  return { walls: [mouth, far], caps: [{ outer: mouth }, { outer: far }] };
}

/** `holeVoid`'s pieces of a cam pair touching or dipping into the cam's floor (fu 599; the layout is `holeVoid`'s doc). */
function camGrooveVoid(h: Hole, mouth: V3[], g: CamGroove): readonly VoidPiece[] {
  if (h.mate!.role === 'bolt') {
    const walls: [V3[], V3[]] = [mouth, holeRing(h, h.depth)];
    const run = camFloorRun(h, g);
    if (g.case === 'touching') return [{ walls, caps: [{ outer: mouth }, { outer: run }] }];
    // The run is [hiP, …, loP]: close it through the notch, loP → its Q → the other Q → hiP.
    const [Q1, Q2] = g.Q!;
    const lo = run[run.length - 1] === g.P[0] ? [Q1, Q2] : [Q2, Q1];
    return [{ walls, caps: [{ outer: mouth }, { polygon: [...run, ...lo] }] }];
  }
  if (g.case === 'touching') return [{ walls: [mouth, g.loop], caps: [{ outer: mouth }] }];
  const n = mouth.length;
  const at = (k: number) => ((k % n) + n) % n;
  const first = g.below[0]!; const last = g.below[g.below.length - 1]!;
  const [M1, M2] = g.M!; const [Q1, Q2] = g.Q!;
  const same = (p: V3, q: V3) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2];
  // The not-below generators as the loop walks them (descending from first − 1 to last + 1); a crossing ON a generator (R6:
  // its M is that mouth vertex's numbers) is the crossing itself, not repeated.
  const u1 = at(first - 1); const u2 = at(last + 1);
  const on1 = same(M1, mouth[u1]!); const on2 = same(M2, mouth[u2]!);
  const top: V3[] = [M1];
  for (let k = first - 1; at(k) !== last; k -= 1) {
    const kk = at(k);
    if (!(kk === u1 && on1) && !(kk === u2 && on2)) top.push(mouth[kk]!);
  }
  top.push(M2);
  if (top.length !== g.loop.length) throw new Error("holeVoid: the groove's loop does not match its generators");
  const bottom = holeRing(h, h.depth);
  const under: V3[] = [M1, ...g.below.map((k) => mouth[k]!), M2];
  const floor: V3[] = [Q1, ...g.below.map((k) => bottom[k]!), Q2];
  return [
    { walls: [top, g.loop], caps: [{ outer: top }], open: true },
    { walls: [under, floor], caps: [{ outer: under }, { outer: floor }], open: true },
  ];
}

/**
 * A single-hole row's depth IN THE WOOD when its bore enters through an end cut's face (aprons spec §3.4; dowelled miters
 * spec §5): measured from the cut face along the bit, `(reach − run)·‖bit‖` (both axial). A square bore's bit is unit and
 * its reach its depth, so its value is `depth − run`, computed as exactly that (G4: byte for byte as before). Undefined
 * for every other row. The ONE formula: the bench line (`holeText` `entryInWood`) and Add apron (`aprons.ts`) read it.
 * `r` is judged whether or not `board.holes` holds it, as holeFaults judges it (cutEntry finds the row on the board).
 */
export function entryWoodDepth(board: Board, r: HoleRow): number | undefined {
  const x = rowEntry(board, r);
  if (!x) return undefined;
  const { h, e } = x;
  if (!tiltedHole(h)) return (r.depth as number) - e.run;
  return (h.reach - e.run) * Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
}

/** A single-hole row's bore and its entry through an end cut's face (`cutEntry`), or null: `entryWoodDepth`'s lookup, shared
 *  with the bench line's miter-face position (`holeText` `miterFaceWhere`). `r` is judged whether or not `board.holes` holds it. */
/**
 * THE point decider (pointed bottoms spec §6): a stored point is used only on a row that is blind, tilted or not since
 * fu 1079 (`pointCandidate`, the row half), not cam-paired (`camRowIds`: ANY hole of the row paired, so a partly paired row is flat
 * through and through) and not entering through an end cut (`rowEntry`: square or tilted). Asked with `row` on the board (an
 * edit or an add in hand replaces or joins its stored row). Text, Properties' Bottom select and `honourPoints` read it;
 * Properties' note reads its body `pointRefusal` for the reason (fu 1083); nothing re-derives it.
 */
export function pointHonoured(board: Board, row: HoleRow): boolean {
  return pointRefusal(board, row) === null;
}

/** Why a point is not used (fu 1083), in `pointHonoured`'s order: `shape` (no point, or not blind), `cam`
 *  (cam-paired), `end-cut` (entering through an end cut); null when it is used. THE decider's body: `pointHonoured` is
 *  `=== null`, so the reasons can never disagree with what is drawn. Properties words each reason. */
export type PointRefusal = 'shape' | 'cam' | 'end-cut';
export function pointRefusal(board: Board, row: HoleRow): PointRefusal | null {
  if (!pointCandidate(row)) return 'shape';
  const b = { ...board, holes: [...board.holes.filter((r) => r.id !== row.id), row] };
  if (camRowIds(b).has(row.id)) return 'cam';
  return b.angleCuts.length === 0 || rowEntry(b, row) === null ? null : 'end-cut';
}

/** `holes` (instances of `board`'s rows) with every point `pointHonoured` refuses dropped: such a hole is copied without
 *  `point`, every other is the SAME object, and a list with nothing to drop is returned as it came (inv 50, identity).
 *  THE one place instances lose a point: `partGeometry`, `holeFaults` and every other instance reader go through it. */
function honourPoints(board: Board, holes: readonly Hole[]): Hole[] {
  if (!holes.some((h) => h.point !== undefined)) return holes as Hole[];
  const drop = new Set<string>();
  for (const id of new Set(holes.flatMap((h) => (h.point !== undefined ? [h.row] : [])))) {
    const r = board.holes.find((x) => x.id === id);
    if (!r || !pointHonoured(board, r)) drop.add(id);
  }
  if (drop.size === 0) return holes as Hole[];
  return holes.map((h) => {
    if (h.point === undefined || !drop.has(h.row)) return h;
    const { point: _p, pointRadius: _r, ...flat } = h;
    return flat;
  });
}

/** Every row's holes (`boardHoles`), points honoured (`honourPoints`): what every reader outside `holes.ts` takes. */
export const honouredHoles = (board: Board): Hole[] => honourPoints(board, boardHoles(board));

export function rowEntry(board: Board, r: HoleRow): { h: Hole; e: CutEntry } | null {
  if (r.count !== 1 || r.depth === 'through' || r.face !== 'length') return null;
  const h = holeInstances(board, r)[0]!;
  const e = cutEntry({ ...board, holes: [...board.holes.filter((x) => x.id !== r.id), r] }, h);
  return e ? { h, e } : null;
}

/**
 * Whether part `b`'s `end` already has a bore ENTERING through its end cut's face (`entryWoodDepth` defined: a single blind
 * headless row on the `length` face at that end that `cutEntry` recognises, square or tilted). Dowel the miters refuses such an
 * end, and so do Spline the miters and Key the miters (dowelled miters spec §7.4, §9: the C8 rule both ways).
 */
export function hasEnteringBore(b: Board, end: CutFrom): boolean {
  return b.holes.some((r) => r.face === 'length' && r.from === end && entryWoodDepth(b, r) !== undefined);
}

/** breaks-out: the face edge the circle runs past (tangent allowed), or null. A curve's waste is `intoCurve`, the same fault kind. */
export function breaksOut(board: Board, h: Hole, entry?: CutEntry | null): { dim: Dimension; side: CutFrom } | null {
  const we = woodEntry(h, entry);
  if (we) return woodBreaksOut(board, h, woodPiece(h, we));
  for (const p of holeEnvelope(h)) { const e = pieceBreaksOut(board, p); if (e) return e; }
  return null;
}
function pieceBreaksOut(board: Board, h: Hole): { dim: Dimension; side: CutFrom } | null {
  if (tiltedHole(h)) return tiltedBreaksOut(board, h);
  for (const i of inPlane(h)) {
    const d = DIMENSION_ORDER[i]!;
    if (h.centre[i]! - h.radius < -HOLE_EPS) return { dim: d, side: 'min' };
    if (h.centre[i]! + h.radius > board[d] + HOLE_EPS) return { dim: d, side: 'max' };
  }
  return null;
}

/** Every in-plane side of its face a SQUARE bore's circle runs past (`pieceBreaksOut`'s tests, both sides of both dimensions;
 *  tangent allowed). Open holes spec §4 (fu 331): `breaksOut` reports the first only; an open notch must cross exactly one. */
function crossedEdges(board: Board, h: Hole): { dim: Dimension; side: CutFrom }[] {
  const out: { dim: Dimension; side: CutFrom }[] = [];
  for (const i of inPlane(h)) {
    const d = DIMENSION_ORDER[i]!;
    if (h.centre[i]! - h.radius < -HOLE_EPS) out.push({ dim: d, side: 'min' });
    if (h.centre[i]! + h.radius > board[d] + HOLE_EPS) out.push({ dim: d, side: 'max' });
  }
  return out;
}

/**
 * THE open-notch predicate (open holes spec §4, §5; fu 331): the edge an OPEN hole opens at, or null. An open hole (`h.open`:
 * set only on an `openPlain` row's holes, so untilted, headless and pointless) that is not a cam pair's (`mate`), crosses
 * exactly ONE in-plane edge, and keeps its centre on the face along that edge's dimension (a centre ON the edge is a
 * half-hole; past it, a sliver). Pure geometry of the hole and the part's size, so every drawing reader may read it (memo-safe
 * under `geometryKey`); the fault exemption in `holeFaults` adds its cam rows and an end-cut entry (a banded side is a notch
 * too, fu 1098 (b)).
 */
export function openNotch(board: Board, h: Hole): { dim: Dimension; side: CutFrom } | null {
  if (h.open !== true || h.mate !== undefined || h.head !== undefined || h.point !== undefined || tiltedHole(h)) return null;
  const edges = crossedEdges(board, h);
  if (edges.length !== 1) return null;
  const e = edges[0]!;
  const c = h.centre[DIMENSION_ORDER.indexOf(e.dim)]!;
  return c >= -HOLE_EPS && c <= board[e.dim] + HOLE_EPS ? e : null;
}

/** The stock box as kept half-spaces (`n·p + d ≥ 0` inside): an open notch's lines are clipped to it (spec §5). */
export function boxPlanes(board: Pick<Board, Dimension>): Plane[] {
  return DIMENSION_ORDER.flatMap((d, i) => {
    const lo: V3 = [0, 0, 0]; lo[i] = 1;
    const hi: V3 = [0, 0, 0]; hi[i] = -1;
    return [{ n: lo, d: 0 }, { n: hi, d: board[d] }];
  });
}

/**
 * An open notch's own lines on the side face it opens through (open holes spec §5, inv 16): where the drawn 48-gon mouth ring
 * and far ring cross the edge's plane, an AXIAL line per side from mouth to far ring, and (stopped) the floor's chord between
 * the far ring's two crossings. A through notch has no chord: its far face's edge across the notch is air, like the mouth's.
 * Each ring is drawn polygon, so these lines meet the clipped rims exactly.
 */
export function notchLines(board: Board, h: Hole, edge: { dim: Dimension; side: CutFrom }): [V3, V3][] {
  const i = DIMENSION_ORDER.indexOf(edge.dim);
  const at = edge.side === 'min' ? 0 : board[edge.dim];
  const inside = (p: V3) => (edge.side === 'min' ? p[i]! - at : at - p[i]!);
  const crossings = (ring: V3[]): V3[] => {
    const out: V3[] = [];
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % ring.length]!;
      const sp = inside(p), sq = inside(q);
      if ((sp >= 0) === (sq >= 0)) return;
      const t = sp / (sp - sq);
      const x: V3 = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])];
      x[i] = at;
      out.push(x);
    });
    return out;
  };
  const mouth = crossings(holeRing(h, 0));
  const far = crossings(holeRing(h, h.depth));
  if (mouth.length !== 2 || far.length !== 2) return [];
  const lines: [V3, V3][] = [[mouth[0]!, far[0]!], [mouth[1]!, far[1]!]];
  if (!h.through) lines.push([far[0]!, far[1]!]);
  return lines;
}

/** A tilted bore (exact, spec §6.3): per in-plane dimension i, the bore's extent is its two end curves' — the mouth
 *  ellipse `c_i ± r·√(1 + m_i²)` and the exit ellipse (the same half-extent) or the bottom disc (`r·√(1 − m_i²/L²)`)
 *  about `c_i + reach·m_i` — tangent allowed. A bore leaving by a side below the mouth (its exit or bottom past it) is
 *  breaks-out on that side; the mouth ellipse contains the square twin's disc, so a tilt never reports less there. */
function tiltedBreaksOut(board: Board, h: Hole): { dim: Dimension; side: CutFrom } | null {
  const L = lenOf(h);
  const far = farOf(h);
  for (const i of inPlane(h)) {
    const d = DIMENSION_ORDER[i]!;
    const m = h.bit[i]!;
    const square = h.radius * Math.sqrt(Math.max(0, 1 - (m * m) / (L * L)));
    // A point piece or slice starts on a disc square to the bit (tilted-point spec §4), as a blind bottom ends on one.
    const mouth = pieceRole(h) === 'point' ? square : h.radius * Math.sqrt(1 + m * m);
    const end = h.through ? mouth : square;
    if (Math.min(h.centre[i]! - mouth, far[i]! - end) < -HOLE_EPS) return { dim: d, side: 'min' };
    if (Math.max(h.centre[i]! + mouth, far[i]! + end) > board[d] + HOLE_EPS) return { dim: d, side: 'max' };
  }
  return null;
}

/** A hole meeting a curve's waste (curves spec §6.3; touching is meeting): along `through` its disc, square to it the
 *  rectangle it projects to on (u, v). The first such curve, or null. A round tenon's square-span view curves are skipped
 *  (final review M2, ruling TFa): they are not curve cuts, and a hole meeting the tenon's zone is the TENON's fault
 *  (`tenonFaults`' meets-feature, KEPT and noted, inv 58), never a hole's breaks-out into "a curve cut". */
export function intoCurve(board: Board, h: Hole, entry?: CutEntry | null): FaultCurve | null {
  board = geometryBoard(board);
  // A tilted entering bore (spec §4): its wood piece's box, the tilted path's box test (CONSERVATIVE).
  const we = woodEntry(h, entry);
  if (we) {
    const { lo, hi } = woodPiece(h, we).box;
    const box = {} as Region;
    DIMENSION_ORDER.forEach((d, i) => { box[d] = [lo[i]!, hi[i]!]; });
    return pieceIntoCurve(board, h, box);
  }
  for (const p of holeEnvelope(h)) { const c = pieceIntoCurve(board, p); if (c) return c; }
  return null;
}
function pieceIntoCurve(board: Board, h: Hole, woodBox?: Region): FaultCurve | null {
  for (const stored of board.curves) {
    // fu 365 (recesses spec R4, R6): a recess is judged on its view (its span along `through`); a joint's waste is skipped.
    const c = recessView(board, stored);
    if (jointSpan(c)) continue;
    const [u, v] = uvDims(c.through);
    const iu = idx(u);
    const iv = idx(v);
    const segs = localSegments(board, c);
    let hit: boolean;
    // A tilted bore (spec §6.3, conservative): its true box (holeRegion) projected on (u, v), whichever way it runs.
    const box = woodBox ?? (tiltedHole(h) ? holeRegion(h) : null);
    if (box) hit = rectMeetsWaste(segs, [box[u][0], box[v][0]], [box[u][1], box[v][1]]);
    else if (h.axis === c.through) hit = circleMeetsWaste(segs, [h.centre[iu]!, h.centre[iv]!], h.radius);
    else {
      const [lo, hi] = span(h);
      const ax = idx(h.axis);
      const other = ax === iu ? iv : iu;
      const box = (k: number) => (k === ax ? [lo, hi] : [h.centre[other]! - h.radius, h.centre[other]! + h.radius]);
      const bu = box(iu);
      const bv = box(iv);
      hit = rectMeetsWaste(segs, [bu[0]!, bv[0]!], [bu[1]!, bv[1]!]);
    }
    // A stopped profile (P14): the hole's extent along `through` must also meet the band extended by BEARING + reach at each stop.
    const sp = spanOf(c);
    if (hit && sp) {
      const reach = squareSpan(c) ? 0 : runoutReach(board, c as ViewCurve);
      const k = idx(c.through);
      const [a, z] = box ? box[c.through] : h.axis === c.through ? span(h) : [h.centre[k]! - h.radius, h.centre[k]! + h.radius];
      hit = z >= sp.lo - (sp.stopLo ? reach : 0) - HOLE_EPS && a <= sp.hi + (sp.stopHi ? reach : 0) + HOLE_EPS;
    }
    if (hit) { const p = profileFields(stored); return { id: c.id, kind: deriveCurveKind(stored, board), ...(p ? { profile: p.kind } : {}) }; }
  }
  // A swept profile (profile runs b1, §4.1, P14): only those boardBodies builds; keyed by its id through `curve` (P7). A
  // tilted bore takes the box footprint test on its true box (spec §6.3, conservative; sweptWasteMeetsBox is closed).
  if (board.profiles.length > 0) {
    const box = woodBox ?? (tiltedHole(h) ? holeRegion(h) : null);
    for (const p of builtSwept(board)) if (box ? sweptWasteMeetsBox(board, p, box) : sweptWasteMeets(board, p, h)) return { id: p.id, kind: null, profile: p.kind };
  }
  return null;
}

/**
 * off-flat: a rectangular cut's region meets the cylinder — the axial spans touching (CONTACT counts: a bottom on a
 * cut's floor leaves zero skin and breaks through, as too-deep's ≥ judges the back face; ruling R3) and the disc
 * reaching strictly inside the region in-plane (in-plane tangency stays allowed),
 * or a point of the cylinder lies on an angle cut's removed side (the linear minimum over each end disc) — except the
 * cut a bore enters through (`skip`, `cutEntry`'s id: its waste run is air; aprons spec §3.4).
 */
export function offFlat(checks: StockChecks, h: Hole, skip?: string, entry?: CutEntry | null): boolean {
  const we = woodEntry(h, entry);
  if (we) return woodOffFlat(checks, h, we, woodPiece(h, we));
  if (entry && skip === entry.cut) return squareEntryOffFlat(checks, h, entry);
  return holeEnvelope(h).some((p) => pieceOffFlat(checks, p, skip));
}

/**
 * Fu 828: a SQUARE entering bore's off-flat. A rectangular cut as `pieceOffFlat` (today's exact test, the whole stored bore);
 * the entered cut skipped; every OTHER angle cut judged over the bore's WOOD piece only (`woodPiece`, the tilted branch's: the
 * cylinder from the miter plane's crossing curve E to the bottom disc D, EXACT over `E ∪ D`), since the run up to the miter
 * plane is air. The wood piece lies inside the stored cylinder, so a bore that entered before (no other plane reached over the
 * cylinder) reaches none over its wood either: its result is unchanged. Only a headless blind bore enters, so `h` is its own
 * envelope.
 */
function squareEntryOffFlat(checks: StockChecks, h: Hole, e: CutEntry): boolean {
  if (pieceOffFlat({ regions: checks.regions, planes: [], endCuts: checks.endCuts }, h)) return true;
  const p = woodPiece(h, e);
  return checks.planes.some((q) => q.cut.id !== e.cut
    && Math.min(q.n[0] * p.ec[0] + q.n[1] * p.ec[1] + q.n[2] * p.ec[2] + q.d - p.extent(q.n), discMin(h, q.n, q.d)) < -HOLE_EPS);
}
/** A SQUARE bore has a point on the plane's removed side: the linear minimum over each end disc. THE one test, read by
 *  `pieceOffFlat` and by `entryOf`'s count of reached cuts, so the cut an entry exempts is the plane off-flat would fault. */
function squareReaches(p: StockPlane, h: Hole): boolean {
  const [u, v] = inPlane(h);
  const ax = idx(h.axis);
  const perp = Math.hypot(p.n[u]!, p.n[v]!);
  return span(h).some((x) => {
    const c = [...h.centre];
    c[ax] = x;
    return p.n[0] * c[0]! + p.n[1] * c[1]! + p.n[2] * c[2]! + p.d - h.radius * perp < -HOLE_EPS;
  });
}
/** `skip`: the id of the cut the bore enters through (`cutEntry`), whose waste run is air. A tilted bore's off-flat
 *  (`tiltedOffFlat`) takes no `skip`. */
function pieceOffFlat({ regions, planes }: StockChecks, h: Hole, skip?: string): boolean {
  if (tiltedHole(h)) return tiltedOffFlat({ regions, planes }, h);
  const [u, v] = inPlane(h);
  const ax = idx(h.axis);
  const s = span(h);
  const inCut = regions.some((r) => {
    const R = [r.length, r.width, r.thickness];
    if (Math.min(s[1], R[ax]![1]) - Math.max(s[0], R[ax]![0]) < -HOLE_EPS) return false;
    const dx = Math.max(R[u]![0] - h.centre[u]!, 0, h.centre[u]! - R[u]![1]);
    const dy = Math.max(R[v]![0] - h.centre[v]!, 0, h.centre[v]! - R[v]![1]);
    return Math.hypot(dx, dy) < h.radius - HOLE_EPS;
  });
  const onSlope = planes.some((p) => p.cut.id !== skip && squareReaches(p, h));
  return inCut || onSlope;
}

/**
 * A tilted bore's off-flat (spec §6.3). Against a rectangular cut CONSERVATIVE: the bore's true box (holeRegion, which
 * contains it) meeting the region, closed (`holeTouchesBox`) — contact anywhere counts, so a bore whose box only grazes a
 * cut is judged off the flat. Against an angle cut EXACT: the minimum of `n·x + d` over the bore is over its end curves
 * (the closed forms above: `ringMin` at the mouth and a through exit, `discMin` at a blind bottom).
 */
function tiltedOffFlat({ regions, planes }: Pick<StockChecks, 'regions' | 'planes'>, h: Hole): boolean {
  if (regions.some((r) => holeTouchesBox(h, r))) return true;
  const start = (p: StockPlane) => (pieceRole(h) === 'point' ? discMin(h, p.n, p.d, h.centre) : ringMin(h, p.n, p.d, h.centre));
  return planes.some((p) => Math.min(start(p), h.through ? ringMin(h, p.n, p.d, farOf(h)) : discMin(h, p.n, p.d)) < -HOLE_EPS);
}

/** too-deep: a blind hole reaching the back face or past it (zero skin breaks through). A tilted bore (exact, spec §6.3):
 *  the bottom disc's deepest point, its centre's axial `reach` plus `r·sin θ` (the disc's half-extent on the face axis). */
export function tooDeep(board: Board, h: Hole): boolean {
  // A headed THROUGH row: its head is blind, and reaching the far face (the bore is already through) is the fault. A
  // headed blind row's head is strictly shallower than its depth (spec §3.2), so the whole row's own depth decides.
  // Fu 572: a far-side counterbore (`h.exit`) adds its own reach from the exit face; the two heads touching is the fault.
  if (h.head && h.through) return holeEnvelope(h)[0]!.depth + (h.exit?.reach ?? 0) > board[h.axis] - HOLE_EPS;
  if (h.through) return false;
  // A tilted bore: the bottom disc's downhill rim, or a point's apex `point` along the bit, whichever is deeper (fu 1079).
  if (tiltedHole(h)) return h.reach + Math.max(h.radius * tanOf(h), h.point ?? 0) / lenOf(h) > board[h.axis] - HOLE_EPS;
  // Pointed bottoms spec §4: a pointed hole's TIP decides (depth + coneReach), closed as the flat floor is.
  return h.depth + (h.point ?? 0) > board[h.axis] - HOLE_EPS;
}

/** too-shallow (ruling T2d): a blind TILTED bore whose bottom disc reaches back to the entry face — its uphill rim,
 *  `reach − r·sin θ` in, at or above the mouth plane: `depth·cos θ ≤ r·sin θ` ⇔ `depth ≤ r·tan θ` (depth along the bit).
 *  Touching is the fault, as too-deep's ≥ (zero skin). Never a square or through bore. */
export function tooShallow(h: Hole): boolean {
  return !h.through && tiltedHole(h) && h.depth <= h.radius * tanOf(h) + HOLE_EPS;
}

/**
 * A hole whose cylinder lies wholly in the stock (ruling R15): it neither breaks out, nor runs off the flat, nor (blind)
 * reaches the back face (or, tilted, back to the entry face: too-shallow) — the per-hole checks holeFaults reports (a curve's waste included), from the same functions. Its wall needs no clipping
 * to the part's bodies (grainTiling's holeMesh). meets-hole does not matter for the wall.
 */
export function holeInStock(board: Board, h: Hole, checks: StockChecks = stockChecks(board)): boolean {
  // A round tenon's pin (fu 1099 (d), builder check Q6): its mouths lie on the tenon's round surface, so it is never drawn whole:
  // its wall is clipped to the stock (the tenon's facets).
  if (h.roundMouths) return false;
  board = geometryBoard(board);
  // A bore entering through an end cut's face (aprons spec §3.4) is never drawn whole: its stored mouth lies in the
  // waste, so it takes the clipped path.
  if (entryOf(checks, h, singleRow(board, h))) return false;
  return !breaksOut(board, h) && !offFlat(checks, h) && !tooDeep(board, h) && !tooShallow(h) && !intoCurve(board, h);
}

/** Which counterbores of a hole are drawn PLUGGED (fu 1085, plug-drawn spec §3; inv 50): THE one decider of the finished views'
 *  filled counterbore and the X-ray's closed void. `head`: the row's `plug` on a counterbore mouth; `exit`: its `exitPlug` on a
 *  far-side counterbore (the stored flags, fu 573 and fu 1087, are `plugs.ts`' too). Both false for a hole whose row is not on
 *  `board` or that is not wholly in the stock (`holeInStock`): the ghost and the views draw only clean holes. */
export interface PluggedEnds { head: boolean; exit: boolean }
export function pluggedEnds(board: Board, h: Hole, checks?: StockChecks): PluggedEnds {
  const row = board.holes.find((r) => r.id === h.row);
  if (!row) return { head: false, exit: false };
  const head = row.plug === true && row.head === 'counterbore';
  const exit = row.exitPlug === true && row.exitHead === 'counterbore';
  if (!head && !exit) return { head: false, exit: false };
  return holeInStock(board, h, checks) ? { head, exit } : { head: false, exit: false };
}

/** `holePieces(h)` less the plugged counterbores' pieces (the open bore the views and the section draw; fu 1085). The very
 *  pieces of `holePieces` when nothing is plugged. */
export function openPieces(board: Board, h: Hole, checks?: StockChecks): readonly Hole[] {
  const ps = holePieces(h);
  const pl = pluggedEnds(board, h, checks);
  if (!pl.head && !pl.exit) return ps;
  return unplugged(ps, pl);
}

const unplugged = (ps: readonly Hole[], pl: PluggedEnds): Hole[] =>
  ps.filter((p) => { const r = pieceRole(p); return !(r === 'head' && pl.head) && !(r === 'exit' && pl.exit); });

/** The AIR of a part's holes for the "is this point air?" readers (fu 1100 (e)): guide-line face hits (`lineFaces.ts`) and the
 *  stock probe (`cuts.ts`), each testing `insideHole` against every entry. A hole with a plugged end (`pluggedEnds`, the views'
 *  one decider) is replaced by its `openPieces`, so the plug is wood; every other hole is passed through as itself. `holes`
 *  itself, untouched, for a part with no plugged row. */
export function airHoles(board: Board, holes: readonly Hole[]): readonly Hole[] {
  if (!hasPlugs(board)) return holes;
  const checks = stockChecks(board);
  return holes.flatMap((h) => {
    const pl = pluggedEnds(board, h, checks);
    return !pl.head && !pl.exit ? [h] : unplugged(holePieces(h), pl);
  });
}

/**
 * THE strict-rule decider (holes spec §2.4): every fault of every hole of `row` on `board`, hole by hole, each hole's
 * faults in the order breaks-out, off-flat, meets-hole, meets-mortise (apron tenons spec §6: CONSERVATIVE, `boreMeetsMortise`),
 * too-deep, too-shallow. `board.holes` may hold `row` (matched by id) or not;
 * the other rows are `board.holes` without it. Exact against the cylinder (closed forms within HOLE_EPS), never sampled:
 * tangent to an edge or a cut passes, touching another hole meets it. A TILTED bore (angled holes spec §6.3): exact or
 * CONSERVATIVE (may over-report, never under-report), never sampled — see each rule.
 *
 * A recognised cam pair (`camPartners`, cam-and-bolt spec §3.2) meets on purpose: its two holes skip each other in the
 * meets-hole search (the search goes on to the next hole, so a third bore meeting either still faults). `camPairs: false`
 * judges every meeting, as the planners that bore sockets (Add/Fit stretcher, Bore leg sockets) must: a socket is never a pair.
 */
export function holeFaults(board: Board, row: HoleRow, opts?: { camPairs?: boolean }): HoleFault[] {
  board = geometryBoard(board);
  // Pointed bottoms spec §6: a point the row does not honour is judged flat (`honourPoints`, with `row` on the board).
  const judged = { ...board, holes: [row, ...board.holes.filter((r) => r.id !== row.id)] };
  const all = honourPoints(judged, [...holeInstances(board, row), ...board.holes.filter((r) => r.id !== row.id).flatMap((r) => holeInstances(board, r))]);
  const mineCount = holeInstances(board, row).length;
  const mine = all.slice(0, mineCount);
  const others = all.slice(mineCount);
  const checks = stockChecks(board);
  const partners = opts?.camPairs === false ? undefined : camPartners([...mine, ...others]);
  // Open holes spec §4 (fu 331): a cam-paired hole takes no exemption, whatever `camPairs` asks of meets-hole.
  const paired = mine.some((h) => h.open) ? (partners ?? camPartners([...mine, ...others])) : null;
  // The edge an open hole may cross without a fault: `openNotch`'s, not cam-paired, not entering an end cut. A banded side
  // too (fu 1098 (b): band first, then bore through band and core, as a rect notch mid-run; strips unchanged).
  const exempt = (h: Hole, e: CutEntry | null): { dim: Dimension; side: CutFrom } | null => {
    if (!h.open || e !== null || paired?.has(h)) return null;
    return openNotch(board, h);
  };
  // Each hole's entry, once (`row` may not be on the board: its own count decides; the others are the board's rows).
  const entries = new Map<Hole, CutEntry | null>([
    ...mine.map((h) => [h, entryOf(checks, h, row.count === 1)] as const),
    ...others.map((o) => [o, entryOf(checks, o, singleRow(board, o))] as const),
  ]);
  // Each hole's envelope, once: the instances here are fresh (unfrozen, so `holeEnvelope` does not memoise them), and the
  // meets-hole pass asks for every pair's (fu 1080: a point's envelope is five pieces).
  const envelopes = new Map<Hole, readonly Hole[]>();
  const env = (h: Hole) => { let v = envelopes.get(h); if (!v) { v = holeEnvelope(h); envelopes.set(h, v); } return v; };
  const boxes = new Map<Hole, Box>();
  const box = (h: Hole) => { let v = boxes.get(h); if (!v) { v = envelopeBox(env(h)); boxes.set(h, v); } return v; };
  const pinStock = boxPinStock(board, row);
  const pinChecks = pinStock ? stockChecks(pinStock) : null;
  const out: HoleFault[] = [];
  for (const h of mine) {
    const e = entries.get(h) ?? null;
    const edge = breaksOut(board, h, e);
    if (edge && !exempt(h, e)) out.push({ index: h.index, kind: 'breaks-out', edge });
    const curve = intoCurve(board, h, e);
    if (curve) out.push({ index: h.index, kind: 'breaks-out', curve });
    // Fu 490 (pinned box joints spec D3): a box-pin bore's off-flat is judged with its finger set's OWN notches filled (the
    // partner's fingers fill them); every other check, and every other cut, as any bore.
    if (offFlat(pinChecks ?? checks, h, e?.cut, e)) out.push({ index: h.index, kind: 'off-flat' });
    const hit = [...mine.filter((o) => o.index !== h.index), ...others].find((o) => partners?.get(h) !== o && meets(h, o, e, entries.get(o), env, box));
    if (hit) {
      const near = camFloorPast(h, hit);
      out.push({ index: h.index, kind: 'meets-hole', other: { row: hit.row, index: hit.index },
        ...(near ? { camFloor: { past: near.past, max: board[near.cam.axis] - HOLE_EPS } } : {}) });
    }
    // Apron tenons spec §6: a bore meeting one of the part's mortises (`boreMeetsMortise`, `mortiseFaults`' own `meets` test).
    if (boreMeetsMortise(board, h)) out.push({ index: h.index, kind: 'meets-mortise' });
    if (tooDeep(board, h)) out.push(h.point !== undefined ? { index: h.index, kind: 'too-deep', point: true } : { index: h.index, kind: 'too-deep' });
    // Fu 449 (tapered sockets spec §4): a reamed bore whose cone closes before its far end, judged at the far end's NARROWEST
    // point (`closingRadius`: a tilted through bore's downhill side). Never doubled with a plain too-deep.
    else if (h.taper !== undefined && closingRadius(h) < TAPER_CLOSES - HOLE_EPS) out.push({ index: h.index, kind: 'too-deep', taper: true });
    // too-shallow is not judged on a tilted entering bore (spec §4): its entry face is the miter, and §3.1's strict crossing
    // condition is its analogue.
    if (!woodEntry(h, e) && tooShallow(h)) out.push({ index: h.index, kind: 'too-shallow' });
  }
  return out;
}
