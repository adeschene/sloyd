import type { Board, CurveCut, CurveSegment, CutFrom, Dimension } from './types';
import { DIMENSION_ORDER } from './geometry';
import type { V3 } from './angleCuts';

/** A point in a face's (u, v). */
export type P2 = [number, number];

/** Inches: closed tests on the true arcs (faults, inside, distance). Far below any bench precision. */
export const CURVE_EPS = 1e-9;
/** Inches: a chord's greatest gap to its arc in the model — viewport, bodies, caps, snap probe (spec §3.1). */
export const CURVE_TOLERANCE = 0.005;
/** Chords per arc in the model, at most (spec §3.1; the timing spike, §3.6). */
export const CURVE_SEGMENTS_MAX = 24;
/** Segments per stored curve, at most: a hand-edited file with more is dropped on load, not expanded (Review Focus 3). */
export const CURVE_SEGMENTS_STORED_MAX = 64;
/** fu 364 (free curves spec F1, F2): a spline's stored through points, at most; and its chords, at most. */
export const SPLINE_THROUGH_MAX = 14;
export const SPLINE_CHORDS_MAX = 96;

/**
 * Every field of `CurveCut` that decides "same curve": all but `id` (spec §6.1). A TABLE CHECKED AGAINST THE TYPE
 * (invariant 40's pattern): a new `CurveCut` field fails `tsc` here, and in FIELD_TEXT below, until it is listed.
 */
export const CURVE_FIELDS = {
  through: true, uFrom: true, vFrom: true, start: true, segments: true, recess: true,
} as const satisfies Record<Exclude<keyof CurveCut, 'id'>, true>;
export const CURVE_KEYS = Object.keys(CURVE_FIELDS) as (keyof typeof CURVE_FIELDS)[];

/** Exact: String() round-trips a finite number; -0 is told from 0. */
const num = (n: number) => (Object.is(n, -0) ? '-0' : String(n));
const segText = (s: CurveSegment) => (s.type === 'line'
  ? `L${num(s.to[0])},${num(s.to[1])}`
  : s.type === 'spline'
    ? `S${num(s.to[0])},${num(s.to[1])};${s.through.map((p) => `${num(p[0])},${num(p[1])}`).join(';')}`
    : `A${num(s.to[0])},${num(s.to[1])},${s.side},${s.rise !== undefined ? `r${num(s.rise)}` : `R${num(s.radius!)}`}`);
const FIELD_TEXT: { [K in keyof typeof CURVE_FIELDS]: (v: CurveCut[K]) => string } = {
  through: (v) => v, uFrom: (v) => v, vFrom: (v) => v,
  start: (v) => `${num(v[0])},${num(v[1])}`,
  segments: (v) => v.map(segText).join(' '),
  // fu 1158 (a): the floor radius appended only when present, so every flat recess's value is byte for byte as before.
  recess: (v) => (v ? `recess:${v.face},${num(v.depth)}${v.floor !== undefined ? `,floor:${num(v.floor)}` : ''}` : ''),
};

/** VIEW-ONLY (P18): a stopped profile's extent along `through` in the geometry view; never stored, never validated.
 *  `square` (round tenons spec §7): every stop is a plain wall square to `through` — a tenon's shoulder — with NO router
 *  run-out; past a stop is wood. Absent on every profile's span, so their values and geometry are as before.
 *  `ramp` (fu 893, ramp stops spec D4): a chamfer's stops are hand-cut ramps of this length (inches) along `through`, the
 *  section scaled down to the arris beyond each stop (`runout.ts`); set only by `profileSpan`. Absent: the router's run-out.
 *  `tongue` (fu 1134 (a), lamb's tongue spec T5): with `ramp`, the stops are LAMB'S TONGUES of that length — the scale an ogee,
 *  (1 + cos πu) / 2, not 1 − u; set only by `profileSpan`. Every ramp reader reads a tongue as a ramp; only the shape asks. */
export interface CurveSpan { lo: number; hi: number; stopLo: boolean; stopHi: boolean; square?: true; ramp?: number; tongue?: true; recess?: true;
  /** fu 1158 (a) (pocket floors spec F3): a stored recess's floor radius; `bodies.ts` turns the walls into the floor on it. */
  floor?: number }
export type ViewCurve = CurveCut & { span?: CurveSpan };
export const spanOf = (c: Omit<CurveCut, 'id'>): CurveSpan | undefined => (c as ViewCurve).span;
/** A view curve whose stops are square walls with no run-out (`CurveSpan.square`: a round tenon's waste). Every reader of a
 *  span that would apply a profile's run-out (its reach, its revolved waste, its faces' names) asks this first. */
export const squareSpan = (c: Omit<CurveCut, 'id'>): boolean => spanOf(c)?.square === true;
/** fu 365 (recesses spec R4): a JOINT's waste (a round tenon's or a dovetail's square span), which the hole and snap readers
 *  skip; a stored recess's span (`recess`) is square too but is a curve to the user, judged and snapped like one. */
export const jointSpan = (c: Omit<CurveCut, 'id'>): boolean => squareSpan(c) && spanOf(c)?.recess !== true;

/** fu 365 (recesses spec R3): THE place a stored recess becomes geometry — its view curve with a square span from its face,
 *  marked `recess`. A curve with no recess is returned as it is (the same object). */
export function recessView<C extends Omit<CurveCut, 'id'>>(board: Pick<Board, Dimension>, c: C): C & { span?: CurveSpan } {
  if (!c.recess) return c;
  const T = board[c.through];
  const { face, depth, floor } = c.recess;
  const fl = floor !== undefined ? { floor } : {};
  const span: CurveSpan = face === 'max'
    ? { lo: T - depth, hi: T, stopLo: true, stopHi: false, square: true, recess: true, ...fl }
    : { lo: 0, hi: depth, stopLo: false, stopHi: true, square: true, recess: true, ...fl };
  return { ...c, span };
}

/** fu 1158 (a) (pocket floors spec F2): the largest floor radius the plan's corners allow — a handhold's end radius, a cut-out's
 *  corner radius; Infinity for any other form (which takes no recess). */
function floorBound(c: Omit<CurveCut, 'id'>): number {
  const h = handholdFields(c);
  if (h) return h.width / 2;
  const k = cutoutFields(c);
  return k ? k.radius : Infinity;
}

/** One curve's comparable value, exact, in CURVE_KEYS order (the cut list's grouping and geometryKey read it). A view
 *  curve's span (P18) is appended; a curve with none keeps its value byte for byte. */
export function curveValues(c: Omit<CurveCut, 'id'>): string {
  // fu 365: `recess` is the last key and only appended when present, so every through curve's value is byte for byte as before.
  const base = CURVE_KEYS.filter((k) => k !== 'recess' || c.recess !== undefined).map((k) => (FIELD_TEXT[k] as (v: unknown) => string)(c[k])).join('|');
  const span = spanOf(c);
  return span ? `${base}|span:${num(span.lo)},${num(span.hi)},${span.stopLo ? 1 : 0},${span.stopHi ? 1 : 0}${span.square ? ',square' : ''}${span.ramp !== undefined ? `,ramp:${num(span.ramp)}` : ''}${span.tongue ? ',tongue' : ''}${span.recess ? ',recess' : ''}` : base;
}

/** Exact equality on every CURVE_FIELDS field (stored values, invariant 18). */
export function sameCurve(a: Omit<CurveCut, 'id'>, b: Omit<CurveCut, 'id'>): boolean {
  return curveValues(a) === curveValues(b);
}

/** A deep copy: no two parts ever hold one array. */
export function copyCurve(c: CurveCut): CurveCut {
  return { ...c, start: [c.start[0], c.start[1]], segments: c.segments.map((s) => (s.type === 'spline'
    ? { ...s, to: [s.to[0], s.to[1]], through: s.through.map((p) => [p[0], p[1]] as [number, number]) }
    : { ...s, to: [s.to[0], s.to[1]] }) as CurveSegment), ...(c.recess ? { recess: { ...c.recess } } : {}) };
}

/**
 * The loader's slack past a half circle (`validateCurveCuts`), for an arc from `at` to `to`: a rise over half its chord
 * (or a radius under it) by no more than this is HELD to the bound, never dropped. The rounding is half an ulp of the
 * coordinates (a chord of (start + span) − start), so it scales with them. Shared so the loader and curveWorld's shape
 * faults cannot disagree.
 */
export function halfCircleSlack(at: readonly [number, number], to: readonly [number, number]): number {
  const chord = Math.hypot(to[0] - at[0], to[1] - at[1]);
  return 4 * Number.EPSILON * Math.max(chord, Math.abs(at[0]), Math.abs(at[1]), Math.abs(to[0]), Math.abs(to[1]));
}

/** u and v of a cut through `through`: the other two dimensions, in DIMENSION_ORDER. */
export function uvDims(through: Dimension): [Dimension, Dimension] {
  return DIMENSION_ORDER.filter((d) => d !== through) as [Dimension, Dimension];
}

/** Twice the signed area of a closed polygon. */
export function twiceArea(pts: readonly P2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a;
}

/** Two closed segments CROSS: they meet at a point interior to both, transversally. Touching at an end, or a
 *  collinear overlap, is not crossing (the Bow touches its edge at its crown). */
export function segmentsCross(a: P2, b: P2, c: P2, d: P2): boolean {
  const o = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  const s = (x: number) => (x > CURVE_EPS ? 1 : x < -CURVE_EPS ? -1 : 0);
  return s(d1) * s(d2) < 0 && s(d3) * s(d4) < 0;
}

export interface LocalLine { kind: 'line'; a: P2; b: P2; segment: number }
export interface LocalArc {
  kind: 'arc'; a: P2; b: P2; centre: P2; radius: number; rise: number; crown: P2;
  /** Signed radians from a to b about the centre: positive is anticlockwise in (u, v). */
  sweep: number;
  segment: number;
}
/**
 * THE loader's drop rule on a well-formed curve's BUILT outline (fu 878 G-b; fu 364 F4): two consecutive points of a spline
 * within CURVE_EPS, no area, or two non-adjacent chords crossing. Judged in the min frame at zero size (a flip never makes or
 * unmakes a crossing), every arc as its chords. ONE predicate: `validateCurveCuts` drops on it; `curveFaults` reports it as
 * `crosses-itself` for a curve holding a spline (a curve of arcs and lines is never asked there, as before).
 */
export function outlineDropped(c: Pick<CurveCut, 'through' | 'start' | 'segments'>): boolean {
  let at: readonly [number, number] = c.start;
  for (const s of c.segments) {
    if (s.type === 'spline') {
      const pts = [at, ...s.through, s.to];
      if (pts.some((p, k) => k > 0 && Math.hypot(p[0] - pts[k - 1]![0], p[1] - pts[k - 1]![1]) <= CURVE_EPS)) return true;
    }
    at = s.to;
  }
  const pts = curveOutline({ length: 0, width: 0, thickness: 0 }, { through: c.through, uFrom: 'min', vFrom: 'min', start: c.start, segments: c.segments }).pts;
  if (Math.abs(twiceArea(pts)) <= CURVE_EPS) return true;
  for (let i = 0; i < pts.length; i += 1) {
    for (let j = i + 2; j < pts.length; j += 1) {
      if (i === 0 && j === pts.length - 1) continue;                     // neighbours across the closing point
      if (segmentsCross(pts[i]!, pts[(i + 1) % pts.length]!, pts[j]!, pts[(j + 1) % pts.length]!)) return true;
    }
  }
  return false;
}

/** fu 364 (free curves spec F2): ONE straight chord of a spline, its `k`th of `n`. The spline IS its chords: every reader of
 *  the true outline reads them as straight pieces; only a join between two of one spline's chords is smooth. */
interface LocalSpline { kind: 'spline'; a: P2; b: P2; segment: number; k: number; n: number; /** `a` is a stored point (the start or a through point). */ knot: boolean }
export type LocalSeg = LocalLine | LocalArc | LocalSpline;

/**
 * fu 364 (free curves spec F1, F2): the natural cubic spline through `pts` (at least two, consecutive ones distinct),
 * parametrised by chord length, as the points of its chords: each knot returned EXACTLY, each span between knots cut into
 * equal parameter steps so a chord's sagitta is within `tolerance` (h²·|x''|max / 8), the total held to `max` (each span's
 * count scaled to a share of `max − n`, at least one). Deterministic, and equivariant under a reflection or translation of the points.
 */
function splinePoints(pts: readonly P2[], tolerance = CURVE_TOLERANCE, max = SPLINE_CHORDS_MAX): { pts: P2[]; knots: Set<number> } {
  const n = pts.length - 1;
  const h = Array.from({ length: n }, (_, i) => Math.hypot(pts[i + 1]![0] - pts[i]![0], pts[i + 1]![1] - pts[i]![1]));
  // Second derivatives M (per coordinate) with M0 = Mn = 0: the tridiagonal system, by the Thomas algorithm.
  const M: P2[] = pts.map(() => [0, 0]);
  if (n >= 2) {
    const m = n - 1;
    const diag: number[] = [], upper: number[] = [], rhs: P2[] = [];
    for (let i = 1; i <= m; i += 1) {
      diag.push(2 * (h[i - 1]! + h[i]!));
      upper.push(h[i]!);
      const s = (k: 0 | 1) => 6 * ((pts[i + 1]![k] - pts[i]![k]) / h[i]! - (pts[i]![k] - pts[i - 1]![k]) / h[i - 1]!);
      rhs.push([s(0), s(1)]);
    }
    for (let i = 1; i < m; i += 1) {
      const w = h[i]! / diag[i - 1]!;    // the sub-diagonal entry of row i is h[i]
      diag[i] = diag[i]! - w * upper[i - 1]!;
      rhs[i] = [rhs[i]![0] - w * rhs[i - 1]![0], rhs[i]![1] - w * rhs[i - 1]![1]];
    }
    for (let i = m - 1; i >= 0; i -= 1) {
      const nx = i + 1 < m ? M[i + 2]! : ([0, 0] as P2);
      M[i + 1] = [(rhs[i]![0] - upper[i]! * nx[0]) / diag[i]!, (rhs[i]![1] - upper[i]! * nx[1]) / diag[i]!];
    }
  }
  const curv = (i: number) => Math.max(Math.hypot(M[i]![0], M[i]![1]), Math.hypot(M[i + 1]![0], M[i + 1]![1]));
  const want = h.map((len, i) => Math.max(1, Math.ceil(len * Math.sqrt(curv(i) / (8 * tolerance)) - 1e-9)));
  const total = want.reduce((x, y) => x + y, 0);
  // Over the cap, each span gets its share of what is left once every span has its one chord (so Σ ≤ (max − n) + n = max).
  const counts = total <= max ? want : want.map((w) => Math.max(1, Math.floor((w * (max - n)) / total)));
  const out: P2[] = [[pts[0]![0], pts[0]![1]]];
  const knots = new Set<number>([0]);
  for (let i = 0; i < n; i += 1) {
    const p = pts[i]!, q = pts[i + 1]!, L = h[i]!;
    for (let j = 1; j < counts[i]!; j += 1) {
      const t = (j / counts[i]!) * L;
      const A = (L - t) / L, B = t / L;
      const C = ((A * A * A - A) * L * L) / 6, D = ((B * B * B - B) * L * L) / 6;
      out.push([A * p[0] + B * q[0] + C * M[i]![0] + D * M[i + 1]![0], A * p[1] + B * q[1] + C * M[i]![1] + D * M[i + 1]![1]]);
    }
    knots.add(out.length);
    out.push([q[0], q[1]]);
  }
  return { pts: out, knots };
}

/**
 * The minor arc from a to b bowing toward `side` of its chord (spec §2.2): rise → radius (R = (c²/4 + h²) / 2h) or
 * radius → rise (h = R − √(R² − c²/4)); the crown is h from the chord's middle on `side`, the centre R − h on the other.
 * Bowing to the LEFT of travel runs CLOCKWISE about the centre (the centre is on the right).
 */
export function arcOf(a: P2, b: P2, side: 'left' | 'right', size: { rise: number } | { radius: number }, segment: number): LocalArc {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const c = Math.hypot(dx, dy);
  const m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const nl: P2 = [-dy / c, dx / c];
  const s = side === 'left' ? 1 : -1;
  let radius: number;
  let rise: number;
  if ('rise' in size) { rise = size.rise; radius = (c * c / 4 + rise * rise) / (2 * rise); }
  else { radius = size.radius; rise = radius - Math.sqrt(Math.max(0, radius * radius - c * c / 4)); }
  const crown: P2 = [m[0] + s * rise * nl[0], m[1] + s * rise * nl[1]];
  const centre: P2 = [m[0] - s * (radius - rise) * nl[0], m[1] - s * (radius - rise) * nl[1]];
  const half = Math.asin(Math.min(1, c / (2 * radius)));
  return { kind: 'arc', a, b, centre, radius, rise, crown, sweep: -s * 2 * half, segment };
}

const flipSide = (s: 'left' | 'right') => (s === 'left' ? 'right' : 'left');

/**
 * A curve's segments in BOARD-LOCAL (u, v) (spec §2.2): a stored coordinate measured from `max` is `dim − c`. Exactly
 * one of the two measured from max is a reflection, which flips every arc's side; both is a half turn, which does not.
 */
export function localSegments(board: Pick<Board, Dimension>, c: Omit<CurveCut, 'id'>): LocalSeg[] {
  const [u, v] = uvDims(c.through);
  const map = (p: readonly number[]): P2 => [c.uFrom === 'min' ? p[0]! : board[u] - p[0]!, c.vFrom === 'min' ? p[1]! : board[v] - p[1]!];
  const reflected = (c.uFrom === 'max') !== (c.vFrom === 'max');
  const out: LocalSeg[] = [];
  let at = map(c.start);
  c.segments.forEach((s, i) => {
    const to = map(s.to);
    if (s.type === 'line') out.push({ kind: 'line', a: at, b: to, segment: i });
    else if (s.type === 'spline') {
      const { pts, knots } = splinePoints([at, ...s.through.map(map), to]);
      const n = pts.length - 1;
      for (let k = 0; k < n; k += 1) out.push({ kind: 'spline', a: pts[k]!, b: pts[k + 1]!, segment: i, k, n, knot: knots.has(k) });
    } else out.push(arcOf(at, to, reflected ? flipSide(s.side) : s.side, s.rise !== undefined ? { rise: s.rise } : { radius: s.radius! }, i));
    at = to;
  });
  return out;
}

/** Chords for one arc: the fewest whose sagitta is within `tolerance`, at least 1, at most `max`. */
export function arcChords(arc: LocalArc, tolerance: number, max: number): number {
  const step = tolerance >= 2 * arc.radius ? Math.PI : 2 * Math.acos(1 - tolerance / arc.radius);
  return Math.min(max, Math.max(1, Math.ceil(Math.abs(arc.sweep) / step - 1e-9)));
}

/** The arc's point at fraction t of its sweep (t = 0 is a, 1 is b — returned exactly). */
export function arcPoint(arc: LocalArc, t: number): P2 {
  if (t === 0) return arc.a;
  if (t === 1) return arc.b;
  const t0 = Math.atan2(arc.a[1] - arc.centre[1], arc.a[0] - arc.centre[0]) + arc.sweep * t;
  return [arc.centre[0] + arc.radius * Math.cos(t0), arc.centre[1] + arc.radius * Math.sin(t0)];
}

/** A segment's unit direction of travel where it starts (`end` false) or ends (`end` true). */
function tangent(s: LocalSeg, end: boolean): P2 {
  if (s.kind === 'line' || s.kind === 'spline') { const d = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); return [(s.b[0] - s.a[0]) / d, (s.b[1] - s.a[1]) / d]; }
  const p = end ? s.b : s.a;
  const r: P2 = [(p[0] - s.centre[0]) / s.radius, (p[1] - s.centre[1]) / s.radius];
  return s.sweep > 0 ? [-r[1], r[0]] : [r[1], -r[0]];
}

export interface Outline {
  /** The waste's outline as a polygon, closed implicitly (the last point joins the first). */
  pts: P2[];
  /** arcEdge[i]: the edge pts[i] → pts[i + 1] is a chord of an arc. */
  arcEdge: boolean[];
  /** smooth[i]: the KEPT surface has no crease through pts[i] — an interior chord vertex, or a join where the two
   *  segments' true tangents are parallel either way (a rounded corner's straight sides run into the arc; the waste
   *  there is a cusp). An arch meeting its edge at an angle is not smooth (spec §3.3). */
  smooth: boolean[];
}

/** The waste outline at `tolerance` (spec §3.1): every arc as chords whose vertices lie ON the true arc. */
export function curveOutline(board: Pick<Board, Dimension>, c: Omit<CurveCut, 'id'>, tolerance = CURVE_TOLERANCE, max = CURVE_SEGMENTS_MAX): Outline {
  const segs = localSegments(board, c);
  const pts: P2[] = [];
  const arcEdge: boolean[] = [];
  const smooth: boolean[] = [];
  segs.forEach((s, i) => {
    const prev = segs[(i - 1 + segs.length) % segs.length]!;
    const tIn = tangent(prev, true);
    const tOut = tangent(s, false);
    pts.push(s.a);
    // fu 364 (F2): a join inside one spline is smooth by construction (its chords sample one C2 curve).
    smooth.push((s.kind === 'spline' && s.k > 0) || Math.abs(tIn[0] * tOut[1] - tIn[1] * tOut[0]) <= CURVE_EPS);
    if (s.kind === 'line') { arcEdge.push(false); return; }
    if (s.kind === 'spline') { arcEdge.push(true); return; }
    const n = arcChords(s, tolerance, max);
    arcEdge.push(true);
    for (let k = 1; k < n; k += 1) { pts.push(arcPoint(s, k / n)); arcEdge.push(true); smooth.push(true); }
  });
  return { pts, arcEdge, smooth };
}

/** The lines along each curve's `through` at its smooth outline points (spec §3.3): board-local, the point with
 *  p[k] = 0, k the through axis, and `n` the unit normals (either sign) of the two outline edges meeting there — the
 *  planes of the two faces that meet along the line without a crease (two chord faces, or a chord face and the straight
 *  face the arc runs into; at a rounded corner's join the outline edge lies on the part's face). curvedEdges judges a
 *  stretch of such a line as no edge only where those two faces are all that meet (bodyEdges' `smooth`). */
export function smoothLines(board: Pick<Board, Dimension | 'curves'>): { k: number; p: V3; n: [V3, V3] }[] {
  const lines = curveSmoothLines(board);
  // Round stock spec R4 (fu 477): two curves' tangent joins on ONE line, the flat between them gone (a turned rung, a bullnose): their
  // own chord faces meet there without a crease.
  const joins: typeof lines = [];
  for (let i = 0; i < lines.length; i += 1) {
    for (let j = i + 1; j < lines.length; j += 1) {
      const a = lines[i]!, b = lines[j]!;
      if (a.curve === b.curve || a.k !== b.k || a.p.some((v, x) => Math.abs(v - b.p[x]!) > CURVE_EPS)) continue;
      for (const x of [0, 1]) for (const y of [0, 1]) if (parallel(a.n[x]!, b.n[y]!)) joins.push({ ...a, n: [a.n[1 - x]!, b.n[1 - y]!] });
    }
  }
  return joins.length === 0 ? lines : [...lines, ...joins];
}

/** Whether two unit normals are one plane's, either way round. */
const parallel = (a: V3, b: V3) => Math.abs(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) - 1) <= 1e-12;

function curveSmoothLines(board: Pick<Board, Dimension | 'curves'>): { k: number; p: V3; n: [V3, V3]; curve: string }[] {
  return board.curves.flatMap((c) => {
    const [u, v] = uvDims(c.through);
    const [ui, vi] = [DIMENSION_ORDER.indexOf(u), DIMENSION_ORDER.indexOf(v)];
    const k = DIMENSION_ORDER.indexOf(c.through);
    const o = curveOutline(board, c);
    const m = o.pts.length;
    const normal = (a: P2, b: P2): V3 => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n: V3 = [0, 0, 0];
      n[ui] = -(b[1] - a[1]) / l;
      n[vi] = (b[0] - a[0]) / l;
      return n;
    };
    return o.pts.flatMap((q, i) => {
      if (!o.smooth[i]) return [];
      const p: V3 = [0, 0, 0];
      p[ui] = q[0];
      p[vi] = q[1];
      const n: [V3, V3] = [normal(o.pts[(i - 1 + m) % m]!, q), normal(q, o.pts[(i + 1) % m]!)];
      return [{ k, p, n, curve: c.id }];
    });
  });
}

/** Point in a closed polygon by ray parity; a point within CURVE_EPS of an edge counts as inside. */
export function inPolygonClosed(poly: readonly P2[], p: P2): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (distToSegment(p, a, b) <= CURVE_EPS) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: P2, a: P2, b: P2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** The outline's polygon with every arc replaced by its chord: the segments' start points. */
export function chordPolygon(segs: readonly LocalSeg[]): P2[] {
  return segs.map((s) => s.a);
}

/** Whether an arc bows into the WOOD (its crown outside the chord polygon: the waste grows — an arch) or into the
 *  WASTE (crown inside or on it: a rounded corner, a bow). Derived, for wording and the geometry path (spec §2.1). */
export function bowsInto(segs: readonly LocalSeg[], arc: LocalArc): 'wood' | 'waste' {
  return inPolygonClosed(chordPolygon(segs), arc.crown) ? 'waste' : 'wood';
}

/** A point's distance to one TRUE segment (spec §3.1: never the chords). An arc: |p − C| − R when the ray from the centre
 *  through p meets the arc (that point lies on the crown's side of the chord), else the nearer end. */
function segDistance(s: LocalSeg, p: P2): number {
  if (s.kind === 'line' || s.kind === 'spline') return distToSegment(p, s.a, s.b);
  const d = Math.hypot(p[0] - s.centre[0], p[1] - s.centre[1]);
  if (d > 0) {
    const q: P2 = [s.centre[0] + ((p[0] - s.centre[0]) * s.radius) / d, s.centre[1] + ((p[1] - s.centre[1]) * s.radius) / d];
    if (crownSide(s, q) >= -CURVE_EPS) return Math.abs(d - s.radius);
  }
  return Math.min(Math.hypot(p[0] - s.a[0], p[1] - s.a[1]), Math.hypot(p[0] - s.b[0], p[1] - s.b[1]));
}

/** Signed distance of p from an arc's chord line, positive toward the crown. */
function crownSide(s: LocalArc, p: P2): number {
  const dx = s.b[0] - s.a[0];
  const dy = s.b[1] - s.a[1];
  const c = Math.hypot(dx, dy);
  const nl = (-dy * (p[0] - s.a[0]) + dx * (p[1] - s.a[1])) / c;      // left of a→b
  const crownLeft = -dy * (s.crown[0] - s.a[0]) + dx * (s.crown[1] - s.a[1]) > 0;
  return crownLeft ? nl : -nl;
}

export function boundaryDistance(segs: readonly LocalSeg[], p: P2): number {
  return Math.min(...segs.map((s) => segDistance(s, p)));
}

/**
 * The waste as a set (spec §2.2): the chord polygon (CLOSED) XOR each arc's lens — the disc on the crown's side of the
 * chord, chord line included. A crown outside the polygon adds its lens (an arch); one inside removes it (a corner), so
 * a point on a corner's chord is not waste. A point within CURVE_EPS of the TRUE outline is in the waste when `mode` is
 * 'closed', out of it when 'open'; elsewhere the XOR decides; the chord's own CURVE_EPS band is
 * settled per arc (an arc bowing into the wood leaves its chord band to the polygon, one bowing into the waste takes it).
 */
export function wasteContains(segs: readonly LocalSeg[], p: P2, mode: 'closed' | 'open'): boolean {
  if (boundaryDistance(segs, p) <= CURVE_EPS) return mode === 'closed';
  let inside = inPolygonClosed(chordPolygon(segs), p);
  for (const s of segs) {
    if (s.kind !== 'arc') continue;
    // The chord band belongs to the polygon (closed), so a lens that ADDS waste (bows into wood) excludes it: the band is
    // waste; a lens that REMOVES waste (bows into waste) includes it: the band is not.
    const band = bowsInto(segs, s) === 'wood' ? crownSide(s, p) > CURVE_EPS : crownSide(s, p) >= -CURVE_EPS;
    if (Math.hypot(p[0] - s.centre[0], p[1] - s.centre[1]) < s.radius && band) inside = !inside;
  }
  return inside;
}

/** Whether a straight side lies along the face rectangle's boundary (both ends on one side line). */
function onRectBoundary(board: Pick<Board, Dimension>, through: Dimension, s: { a: P2; b: P2 }): boolean {
  const [u, v] = uvDims(through);
  const on = (k: 0 | 1, val: number) => Math.abs(s.a[k] - val) <= CURVE_EPS && Math.abs(s.b[k] - val) <= CURVE_EPS;
  return on(0, 0) || on(0, board[u]) || on(1, 0) || on(1, board[v]);
}

/**
 * Air for the stock probe (P3): inside the closed waste, except ON the kept surface — an arc, or a straight side that is
 * not along the face boundary. So the lattice point in the middle of an arched edge is air; an arc's end is stock.
 */
export function isAir(board: Pick<Board, Dimension>, c: Omit<CurveCut, 'id'>, p: P2): boolean {
  const segs = localSegments(board, c);
  if (!wasteContains(segs, p, 'closed')) return false;
  return !segs.some((s) => segDistance(s, p) <= CURVE_EPS && (s.kind === 'arc' || !onRectBoundary(board, c.through, s)));
}

/**
 * A simple polygon's convex pieces by ear clipping, the triangles then merged across diagonals while convex (fu 368),
 * each CCW, each edge flagged when it is an ORIGINAL arc chord (diagonals never are). A convex input comes back whole (CCW). The pieces partition the polygon; a zero-area ear
 * (three collinear vertices — a straight side with a vertex on it, or a Bow's crown touching its edge) is dropped,
 * since it holds no waste.
 */
export function convexPieces(pts: P2[], arcEdge: boolean[]): { pts: P2[]; onArc: boolean[] }[] {
  const ccw = twiceArea(pts) > 0;
  const P = ccw ? pts : [...pts].reverse();
  // Edge i of the reversed polygon is edge (n - 2 - i) of the original: P[i] → P[i+1] = pts[n-1-i] → pts[n-2-i].
  const n = P.length;
  const flag = ccw ? arcEdge : P.map((_, i) => arcEdge[(n - 2 - i + n) % n]!);
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  if (P.every((p, i) => cross(p, P[(i + 1) % n]!, P[(i + 2) % n]!) >= -CURVE_EPS)) return [{ pts: P, onArc: flag }];
  // Ear clipping on indices; an edge (i, i+1 mod n) of the original keeps its flag.
  const idx = P.map((_, i) => i);
  const tris: [number, number, number][] = [];
  const same = (a: P2, b: P2) => a[0] === b[0] && a[1] === b[1];
  while (idx.length > 3) {
    let clipped = false;
    // A strictly convex ear holding no other vertex (a vertex ON its boundary blocks it: the Bow's crown).
    for (let k = 0; k < idx.length && !clipped; k += 1) {
      const i0 = idx[(k - 1 + idx.length) % idx.length]!;
      const i1 = idx[k]!;
      const i2 = idx[(k + 1) % idx.length]!;
      if (cross(P[i0]!, P[i1]!, P[i2]!) <= CURVE_EPS) continue;
      const inside = idx.some((j) => j !== i0 && j !== i1 && j !== i2 && !same(P[j]!, P[i0]!) && !same(P[j]!, P[i1]!) && !same(P[j]!, P[i2]!)
        && cross(P[i0]!, P[i1]!, P[j]!) >= 0 && cross(P[i1]!, P[i2]!, P[j]!) >= 0 && cross(P[i2]!, P[i0]!, P[j]!) >= 0);
      if (inside) continue;
      tris.push([i0, i1, i2]);
      idx.splice(k, 1);
      clipped = true;
    }
    if (clipped) continue;
    // No convex ear: a vertex in a straight run (collinear neighbours) holds no area — drop it. Its edge flags are lost
    // only for a zero-area remainder, never for an edge of a piece that is kept.
    const k = idx.findIndex((i1, k2) => {
      const i0 = idx[(k2 - 1 + idx.length) % idx.length]!;
      const i2 = idx[(k2 + 1) % idx.length]!;
      return Math.abs(cross(P[i0]!, P[i1]!, P[i2]!)) <= CURVE_EPS;
    });
    if (k < 0) break; // not a simple polygon: what is left is not triangulated (a loaded curve never CROSSES itself as drawn,
                      // fu 878 G-b; an outline that only TOUCHES itself, as a Bow's crown does its edge, can still reach here)
    idx.splice(k, 1);
  }
  if (idx.length === 3) tris.push([idx[0]!, idx[1]!, idx[2]!]);
  const edgeFlag = (a: number, b: number) => (b === (a + 1) % n ? flag[a]! : false);
  // fu 368: the ear-clip triangles merged across their diagonals (Hertel–Mehlhorn) while the merged piece stays STRICTLY
  // convex at both ends of the removed diagonal. Every piece's planes, extended, slice the part (boardBodies' SPLIT), so
  // fewer pieces is fewer bodies: the L-shaped notch's 14 triangles were 83 bodies. Greedy in clip order: deterministic.
  const polys: number[][] = tris.filter(([a, b, c]) => cross(P[a]!, P[b]!, P[c]!) > CURVE_EPS).map((t) => [...t]);
  const convexAt = (poly: number[], k: number) =>
    cross(P[poly[(k - 1 + poly.length) % poly.length]!]!, P[poly[k]!]!, P[poly[(k + 1) % poly.length]!]!) > CURVE_EPS;
  for (let merged = true; merged;) {
    merged = false;
    for (let x = 0; x < polys.length && !merged; x += 1) {
      const p = polys[x]!;
      for (let e = 0; e < p.length && !merged; e += 1) {
        const a = p[e]!, b = p[(e + 1) % p.length]!;
        if (b === (a + 1) % n || a === (b + 1) % n) continue;   // an original edge, not a diagonal
        const y = polys.findIndex((q, j) => j !== x && q.some((v, k) => v === b && q[(k + 1) % q.length] === a));
        if (y < 0) continue;
        const q = polys[y]!;
        // p from b round to a, then q from a round to b without its ends: the diagonal a–b removed.
        const pb = [...p.slice((e + 1) % p.length), ...p.slice(0, (e + 1) % p.length)];
        const ka = q.indexOf(a);
        const qa = [...q.slice(ka), ...q.slice(0, ka)];
        const m = [...pb, ...qa.slice(1, -1)];
        if (!convexAt(m, m.indexOf(a)) || !convexAt(m, m.indexOf(b))) continue;
        polys[x] = m;
        polys.splice(y, 1);
        merged = true;
      }
    }
  }
  return polys.map((poly) => ({
    pts: poly.map((i) => P[i]!),
    onArc: poly.map((i, k) => edgeFlag(i, poly[(k + 1) % poly.length]!)),
  }));
}

type Half = { n: V3; d: number };

/** A (u, v) half-plane lifted into board-local 3D: no component along `through`. */
function lifter(through: Dimension): (n: P2, d: number) => Half {
  const [u, v] = uvDims(through);
  const iu = DIMENSION_ORDER.indexOf(u);
  const iv = DIMENSION_ORDER.indexOf(v);
  return (n, d) => { const N: V3 = [0, 0, 0]; N[iu] = n[0]; N[iv] = n[1]; return { n: N, d }; };
}

/**
 * P6's premise, checked (with `curvePlan`'s one-arc-run rule): the wood is convex at every outline vertex OFF the face
 * boundary, and at every arc–arc join (`always`, outline indices) wherever it lies — the waste's corner there is reflex
 * or straight. Two arcs that each bow into the waste can still meet in a convex WASTE corner (a reflex wood corner, from a
 * hand-edited file); their chord planes, extended, would then remove wood past the other arc. Such a curve splits instead
 * (the same wood, by the agreement test). Every canonical form passes: chord vertices of an arc bowing into the waste are
 * reflex in it, and every other vertex lies on the boundary.
 */
function woodConvexOffBoundary(board: Pick<Board, Dimension>, through: Dimension, pts: readonly P2[], always: ReadonlySet<number>): boolean {
  const [u, v] = uvDims(through);
  const s = twiceArea(pts) > 0 ? 1 : -1;
  const onBoundary = (p: P2) => Math.abs(p[0]) <= CURVE_EPS || Math.abs(p[0] - board[u]) <= CURVE_EPS
    || Math.abs(p[1]) <= CURVE_EPS || Math.abs(p[1] - board[v]) <= CURVE_EPS;
  return pts.every((p, i) => {
    if (onBoundary(p) && !always.has(i)) return true;
    const a = pts[(i - 1 + pts.length) % pts.length]!;
    const b = pts[(i + 1) % pts.length]!;
    return s * ((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) <= CURVE_EPS;
  });
}

/**
 * How `boardBodies` removes one curve's waste (spec §3.2, P6). CLIP — every arc bows into the waste, every straight
 * side lies along the face boundary, the arcs form ONE run (two runs part the wood: each run's planes keep its own side),
 * and the wood is convex at every off-boundary vertex and arc–arc join, so the wood left is convex near the curve: one kept half-plane per chord, the side
 * holding the arc's centre. SPLIT otherwise: the waste polygon's convex pieces (`splitPieces`). Planes are board-local
 * 3D with no component along `through`. Null when the outline has no area.
 */
export function curvePlan(board: Pick<Board, Dimension>, c: Omit<CurveCut, 'id'>):
  { clip: true; planes: Half[] } | { clip: false; pieces: { planes: Half[]; onArc: boolean[] }[] } | null {
  const lift = lifter(c.through);
  const segs = localSegments(board, c);
  const o = curveOutline(board, c);
  if (Math.abs(twiceArea(o.pts)) <= CURVE_EPS) return null;
  // Each chord's arc: the chords of segment k run from its start to its end, in outline order; and where each segment
  // starts in the outline.
  const arcOfEdge: LocalArc[] = [];
  const startAt: number[] = [];
  let at = 0;
  for (const s of segs) {
    startAt.push(at);
    if (s.kind === 'line' || s.kind === 'spline') { at += 1; continue; }   // a spline chord never clips (`clips` below)
    const n = arcChords(s, CURVE_TOLERANCE, CURVE_SEGMENTS_MAX);
    for (let k = 0; k < n; k += 1) arcOfEdge[at + k] = s;
    at += n;
  }
  const isArc = (i: number) => segs[(i + segs.length) % segs.length]!.kind === 'arc';
  // An arc–arc join is checked even on the boundary (two arcs meeting there in a convex waste corner part the wood).
  const joins = new Set(segs.flatMap((s, i) => (s.kind === 'arc' && isArc(i - 1) ? [startAt[i]!] : [])));
  const clips = segs.every((s) => (s.kind === 'arc' ? bowsInto(segs, s) === 'waste' : onRectBoundary(board, c.through, s)))
    && segs.filter((s, i) => s.kind === 'arc' && !isArc(i - 1)).length <= 1
    && woodConvexOffBoundary(board, c.through, o.pts, joins);
  if (!clips) return { clip: false, pieces: splitPieces(board, c) };
  const planes: Half[] = [];
  for (let i = 0; i < o.pts.length; i += 1) {
    if (!o.arcEdge[i]) continue;
    const p = o.pts[i]!;
    const q = o.pts[(i + 1) % o.pts.length]!;
    const arc = arcOfEdge[i]!;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let n: P2 = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    if (n[0] * (arc.centre[0] - p[0]) + n[1] * (arc.centre[1] - p[1]) < 0) n = [-n[0], -n[1]];
    planes.push(lift(n, -(n[0] * p[0] + n[1] * p[1])));
  }
  return { clip: true, planes };
}

/**
 * The SPLIT plan's pieces for one curve (spec §3.2): the waste polygon's convex pieces (`convexPieces`), each as inside
 * half-planes — n points INTO the waste, a CCW piece's inside being the left of each edge — with its arc-chord edges
 * flagged. `curvePlan` uses it for a curve that does not clip; the clip/split agreement test forces it for one that does.
 */
export function splitPieces(board: Pick<Board, Dimension>, c: Omit<CurveCut, 'id'>): { planes: Half[]; onArc: boolean[] }[] {
  const lift = lifter(c.through);
  const o = curveOutline(board, c);
  const m = o.pts.length;
  const same = (a: P2, b: P2) => a[0] === b[0] && a[1] === b[1];
  // An edge of the outline itself (either way round), not a diagonal between two pieces.
  const onOutline = (p: P2, q: P2) => o.pts.some((x, j) => { const y = o.pts[(j + 1) % m]!; return (same(x, p) && same(y, q)) || (same(x, q) && same(y, p)); });
  return convexPieces(o.pts, o.arcEdge).map(({ pts, onArc }) => {
    const edges = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length]!;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const n: P2 = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
      return { h: lift(n, -(n[0] * p[0] + n[1] * p[1])), arc: onArc[i]!, diagonal: !onOutline(p, q) };
    });
    // Final review F3: the diagonals last. subtractPieces peels a body plane by plane, each fragment bounded by the planes
    // before it; a diagonal (inside the waste) peeled early runs its extension through wood the waste never reaches and
    // splits it for nothing (a four-edge bead top: 51 bodies -> 4, an ogee's 100 -> 51). The same waste and wood in any
    // order. A convex waste (one piece) has no diagonal: its order is the outline's, as before.
    const order = [...edges.filter((e) => !e.diagonal), ...edges.filter((e) => e.diagonal)];
    return { onArc: order.map((e) => e.arc), planes: order.map((e) => e.h) };
  });
}

/** Where a closed segment p0→p1 meets an arc (closed: tangency counts), as points. */
function segArcHits(p0: P2, p1: P2, s: LocalArc): P2[] {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.abs(Math.hypot(p0[0] - s.centre[0], p0[1] - s.centre[1]) - s.radius) <= CURVE_EPS && crownSide(s, p0) >= -CURVE_EPS ? [p0] : [];
  const t0 = ((s.centre[0] - p0[0]) * dx + (s.centre[1] - p0[1]) * dy) / l2;
  const fx = p0[0] + t0 * dx - s.centre[0];
  const fy = p0[1] + t0 * dy - s.centre[1];
  const dist = Math.hypot(fx, fy);
  if (dist > s.radius + CURVE_EPS) return [];
  const half = Math.sqrt(Math.max(0, s.radius * s.radius - dist * dist)) / Math.sqrt(l2);
  const out: P2[] = [];
  for (const t of half === 0 ? [t0] : [t0 - half, t0 + half]) {
    if (t < -CURVE_EPS || t > 1 + CURVE_EPS) continue;
    const q: P2 = [p0[0] + t * dx, p0[1] + t * dy];
    if (crownSide(s, q) >= -CURVE_EPS) out.push(q);
  }
  return out;
}

/** Where a closed segment meets a line segment (closed): the crossing point, or both ends of a collinear overlap. */
function segSegHits(p0: P2, p1: P2, a: P2, b: P2): P2[] {
  const r: P2 = [p1[0] - p0[0], p1[1] - p0[1]];
  const s: P2 = [b[0] - a[0], b[1] - a[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  const qp: P2 = [a[0] - p0[0], a[1] - p0[1]];
  if (Math.abs(den) <= CURVE_EPS * Math.hypot(...r) * Math.hypot(...s)) {
    // Parallel: collinear overlap only.
    if (distToSegment(a, p0, p1) > CURVE_EPS && distToSegment(b, p0, p1) > CURVE_EPS && distToSegment(p0, a, b) > CURVE_EPS && distToSegment(p1, a, b) > CURVE_EPS) return [];
    return [a, b, p0, p1].filter((p) => distToSegment(p, p0, p1) <= CURVE_EPS && distToSegment(p, a, b) <= CURVE_EPS);
  }
  const t = (qp[0] * s[1] - qp[1] * s[0]) / den;
  const w = (qp[0] * r[1] - qp[1] * r[0]) / den;
  const tol = 1e-12;
  return t >= -tol && t <= 1 + tol && w >= -tol && w <= 1 + tol ? [[p0[0] + t * r[0], p0[1] + t * r[1]]] : [];
}

/** Every point where a closed segment meets the true outline. */
function boundaryHits(segs: readonly LocalSeg[], p0: P2, p1: P2): P2[] {
  return segs.flatMap((s) => (s.kind === 'arc' ? segArcHits(p0, p1, s) : segSegHits(p0, p1, s.a, s.b)));
}

/** A disc meets the waste (closed: touching meets) — a hole whose axis runs along `through` (spec §6.3). */
export function circleMeetsWaste(segs: readonly LocalSeg[], centre: P2, r: number): boolean {
  return wasteContains(segs, centre, 'closed') || boundaryDistance(segs, centre) <= r + CURVE_EPS;
}

/** An axis-aligned rectangle [lo, hi] meets the waste (closed) — a hole square to `through`, projected (spec §6.3). */
export function rectMeetsWaste(segs: readonly LocalSeg[], lo: P2, hi: P2): boolean {
  const corners: P2[] = [[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]];
  if (corners.some((p) => wasteContains(segs, p, 'closed'))) return true;
  const inRect = (p: P2) => p[0] >= lo[0] - CURVE_EPS && p[0] <= hi[0] + CURVE_EPS && p[1] >= lo[1] - CURVE_EPS && p[1] <= hi[1] + CURVE_EPS;
  if (segs.some((s) => inRect(s.a) || (s.kind === 'arc' && inRect(s.crown)))) return true;
  return corners.some((p, i) => boundaryHits(segs, p, corners[(i + 1) % 4]!).length > 0);
}

/**
 * An axis-aligned rectangle [lo, hi] OVERLAPS the waste by more than float noise (joinery features spec §3.3, P4: touching
 * passes): the rectangle shrunk by 2·CURVE_EPS per side, then `rectMeetsWaste`'s closed test on it, so a rect that only
 * touches (an edge on a leg, a side tangent to a crown) is CURVE_EPS clear. Empty once shrunk: false.
 * One difference from calling `rectMeetsWaste`: a side counts only where a stretch of it lies inside the waste
 * (`wasteOnSegment`), never on a lone outline hit. `segArcHits` admits a hit up to CURVE_EPS past a side's end in its
 * PARAMETER (CURVE_EPS × the side's length), and a circle crossing just past an arc's end (a side touching a Bow's end edge
 * at the height its arc starts); either would count a touching rect as an overlap.
 */
export function rectOverlapsWaste(segs: readonly LocalSeg[], lo: P2, hi: P2): boolean {
  const e = 2 * CURVE_EPS;
  const a: P2 = [lo[0] + e, lo[1] + e];
  const b: P2 = [hi[0] - e, hi[1] - e];
  if (b[0] < a[0] || b[1] < a[1]) return false;
  const corners: P2[] = [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
  if (corners.some((p) => wasteContains(segs, p, 'closed'))) return true;
  const inRect = (p: P2) => p[0] >= a[0] - CURVE_EPS && p[0] <= b[0] + CURVE_EPS && p[1] >= a[1] - CURVE_EPS && p[1] <= b[1] + CURVE_EPS;
  if (segs.some((s) => inRect(s.a) || (s.kind === 'arc' && inRect(s.crown)))) return true;
  // A side enters the waste only where a stretch of it lies inside (wasteOnSegment): a lone hit is not enough, since
  // segArcHits' tolerance can report a crossing just past an arc's end (a side touching a Bow's end edge at the height
  // its arc starts).
  return corners.some((p, i) => wasteOnSegment(segs, p, corners[(i + 1) % 4]!) > CURVE_EPS);
}

/**
 * The length of the segment a→b that lies inside the CLOSED waste (P6: "touches the joined end with positive area"). The
 * segment is cut at a, b, every point where it meets the true outline (`boundaryHits`) and every outline vertex within
 * CURVE_EPS of it (a boundary line running ALONG the segment need not cross it); each gap counts whole when its midpoint
 * is in the waste ('closed'). A waste meeting the segment at a point only (a full-length arch at its end) gives 0.
 */
export function wasteOnSegment(segs: readonly LocalSeg[], a: P2, b: P2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len === 0) return 0;
  const param = (q: P2) => ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (len * len);
  const onLine = segs.map((s) => s.a).filter((q) => distToSegment(q, a, b) <= CURVE_EPS);
  const ts = [0, 1, ...[...boundaryHits(segs, a, b), ...onLine].map((q) => Math.max(0, Math.min(1, param(q))))].sort((x, y) => x - y);
  let inside = 0;
  for (let k = 0; k + 1 < ts.length; k += 1) {
    const t0 = ts[k]!;
    const t1 = ts[k + 1]!;
    if (t1 - t0 <= 0) continue;
    const m = (t0 + t1) / 2;
    if (wasteContains(segs, [a[0] + m * dx, a[1] + m * dy], 'closed')) inside += (t1 - t0) * len;
  }
  return inside;
}

export type CurveFaultKind = 'runs-off' | 'cuts-through' | 'crosses-itself' | 'too-deep' | 'floor-too-big';
export interface CurveFault { kind: CurveFaultKind; edge?: { dim: Dimension; side: CutFrom } }

/** The arc's points at 0°, 90°, 180°, 270° about its centre that lie on it: with its ends, its extremes in u and v. */
function arcExtremes(s: LocalArc): P2[] {
  const out: P2[] = [];
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
    const q: P2 = [s.centre[0] + dx * s.radius, s.centre[1] + dy * s.radius];
    if (crownSide(s, q) >= -CURVE_EPS) out.push(q);
  }
  return out;
}

/**
 * The bounding rectangle of a curve's waste in STORED (u, v) — measured from `uFrom`/`vFrom`, as `start` and `to` are —
 * over the TRUE arcs (an arc's outward extremes count, not only its chord ends), clipped to the face (AI-curves spec §2.2).
 * The design checks' contact step (`contactRegions`) gives the whole of it up. Built on the stored points as given (a
 * reflection maps the face rectangle onto itself, so stored arcs keep their stored sides and the clip is the same).
 */
export function wasteBounds(board: Pick<Board, Dimension>, c: Omit<CurveCut, 'id'>): { lo: [number, number]; hi: [number, number] } {
  const [u, v] = uvDims(c.through);
  const segs = localSegments(board, { ...c, uFrom: 'min', vFrom: 'min' });
  const pts = segs.flatMap((s) => (s.kind === 'arc' ? [s.a, s.b, ...arcExtremes(s)] : [s.a, s.b]));
  const clip = (x: number, size: number) => Math.min(size, Math.max(0, x));
  return {
    lo: [clip(Math.min(...pts.map((p) => p[0])), board[u]), clip(Math.min(...pts.map((p) => p[1])), board[v])],
    hi: [clip(Math.max(...pts.map((p) => p[0])), board[u]), clip(Math.max(...pts.map((p) => p[1])), board[v])],
  };
}

/**
 * Every edge of the face an outline passes, in the order u min, u max, v min, v max (P4): `curveFaults`' runs-off test,
 * its ONE home. `curveFaults` reports the FIRST; the panels' refusal compares them ALL, so an edit that runs off a NEW edge
 * is refused while one that stays on the stored curve's edges is not (code review R14, the user's ruling 2026-11-24).
 */
export function runsOffEdges(board: Pick<Board, Dimension>, c: Omit<CurveCut, 'id'>): { dim: Dimension; side: CutFrom }[] {
  const [u, v] = uvDims(c.through);
  const U = board[u];
  const V = board[v];
  const segs = localSegments(board, c);
  const pts = segs.flatMap((s) => (s.kind === 'arc' ? [s.a, s.b, ...arcExtremes(s)] : [s.a, s.b]));
  const passes: [boolean, { dim: Dimension; side: CutFrom }][] = [
    [pts.some((p) => p[0] < -CURVE_EPS), { dim: u, side: 'min' }],
    [pts.some((p) => p[0] > U + CURVE_EPS), { dim: u, side: 'max' }],
    [pts.some((p) => p[1] < -CURVE_EPS), { dim: v, side: 'min' }],
    [pts.some((p) => p[1] > V + CURVE_EPS), { dim: v, side: 'max' }],
  ];
  return passes.filter(([hit]) => hit).map(([, e]) => e);
}

/**
 * THE fault decider (spec §2.5), exact against the true arcs:
 * - `runs-off`: a point of the outline outside the face rectangle (on it is allowed); the edge is the first side passed,
 *   in the order u min, u max, v min, v max (P4);
 * - `cuts-through`: the kept face is empty or in pieces — judged on the face's boundary loop: the parts of it inside the
 *   (closed) waste form two or more runs, or the whole loop. A touch counts (zero thickness is no wood).
 */
export function curveFaults(board: Pick<Board, Dimension>, c: Omit<CurveCut, 'id'>): CurveFault[] {
  // fu 364 (free curves spec F4): a curve holding a spline whose outline the loader would DROP (`outlineDropped`, the ONE
  // predicate) is `crosses-itself` and nothing else: the waste tests assume a simple outline, and every writer is refused it.
  if (c.segments.some((s) => s.type === 'spline') && outlineDropped(c)) return [{ kind: 'crosses-itself' }];
  const [u, v] = uvDims(c.through);
  const U = board[u];
  const V = board[v];
  const segs = localSegments(board, c);
  const out: CurveFault[] = [];
  const first = runsOffEdges(board, c)[0];
  if (first) out.push({ kind: 'runs-off', edge: first });
  // fu 365 (recesses spec R5): a recess reaching the far face would cut through; kept, named.
  if (c.recess && c.recess.depth >= board[c.through] - CURVE_EPS) out.push({ kind: 'too-deep' });
  // fu 1158 (a) (pocket floors spec F2): a floor radius past the depth, or tighter than the plan's corners (a handhold's ends, a
  // cut-out's corners: no bit of that radius turns them), is kept and named; it builds as stored.
  if (c.recess?.floor !== undefined && c.recess.floor > Math.min(c.recess.depth, floorBound(c)) + CURVE_EPS) out.push({ kind: 'floor-too-big' });
  // The boundary loop, parametrised from (0, 0) anticlockwise: the four sides as segments.
  const loop: [P2, P2][] = [[[0, 0], [U, 0]], [[U, 0], [U, V]], [[U, V], [0, V]], [[0, V], [0, 0]]];
  const samples: P2[] = [];
  for (const [p0, p1] of loop) {
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const ts = [0, ...boundaryHits(segs, p0, p1).map((q) => Math.hypot(q[0] - p0[0], q[1] - p0[1]) / len)].sort((a, b) => a - b);
    const cuts: number[] = [];
    for (const t of ts) if (!cuts.length || t - cuts[cuts.length - 1]! > 1e-12) cuts.push(Math.max(0, Math.min(1, t)));
    if (cuts[cuts.length - 1]! < 1 - 1e-12) cuts.push(1);
    for (let k = 0; k + 1 < cuts.length; k += 1) {
      const at = (t: number): P2 => [p0[0] + t * (p1[0] - p0[0]), p0[1] + t * (p1[1] - p0[1])];
      samples.push(at(cuts[k]!), at((cuts[k]! + cuts[k + 1]!) / 2));
    }
  }
  const inside = samples.map((p) => wasteContains(segs, p, 'closed'));
  if (inside.every(Boolean)) { out.push({ kind: 'cuts-through' }); return out; }
  // Runs of `true`, around the loop: count the starts (a true after a false).
  const runs = inside.filter((b, i) => b && !inside[(i - 1 + inside.length) % inside.length]).length;
  if (runs >= 2) out.push({ kind: 'cuts-through' });
  return out;
}

// ── Canonical forms (spec §2.2): one writer and one reader per row type. A reader returns null for a stored form its row
//    cannot represent exactly (the angle-cuts rule): the row then shows the bench line and Remove only.

export interface ArchFields { through: Dimension; along: Dimension; side: CutFrom; from: CutFrom; start: number; span: number; rise: number }

/** An Arch (or Half-round notch: rise = span / 2) on the `side` edge of the in-face dimension that is not `along`,
 *  from `start` to `start + span` measured from `from`'s end of `along`, bowing `rise` into the wood.
 *  The stored chord is `(start + span) − start`, which need not be `span` exactly (a metric start): a notch's rise is
 *  stored as half the STORED chord, and a rise within rounding of it is held to it, so the loader (which drops
 *  `rise > chord / 2`) keeps it and it reads back as a notch. Any other rise is stored as given. */
export function archCurve(f: ArchFields): Omit<CurveCut, 'id'> {
  const [u] = uvDims(f.through);
  const end = f.start + f.span;
  const chord = end - f.start;
  const rise = f.rise === f.span / 2 || (f.rise < f.span / 2 && f.rise > chord / 2) ? chord / 2 : f.rise;
  if (f.along === u) {
    return { through: f.through, uFrom: f.from, vFrom: f.side, start: [f.start, 0],
      segments: [{ type: 'arc', to: [end, 0], side: 'left', rise }, { type: 'line', to: [f.start, 0] }] };
  }
  return { through: f.through, uFrom: f.side, vFrom: f.from, start: [0, f.start],
    segments: [{ type: 'arc', to: [0, end], side: 'right', rise }, { type: 'line', to: [0, f.start] }] };
}

export function archFields(c: Omit<CurveCut, 'id'>): ArchFields | null {
  if (c.segments.length !== 2) return null;
  const [a, l] = c.segments as [CurveSegment, CurveSegment];
  if (a.type !== 'arc' || a.rise === undefined || l.type !== 'line') return null;
  if (l.to[0] !== c.start[0] || l.to[1] !== c.start[1]) return null;
  const [u, v] = uvDims(c.through);
  if (c.start[1] === 0 && a.to[1] === 0 && a.to[0] > c.start[0] && a.side === 'left') {
    return { through: c.through, along: u, side: c.vFrom, from: c.uFrom, start: c.start[0], span: a.to[0] - c.start[0], rise: a.rise };
  }
  if (c.start[0] === 0 && a.to[0] === 0 && a.to[1] > c.start[1] && a.side === 'right') {
    return { through: c.through, along: v, side: c.uFrom, from: c.vFrom, start: c.start[1], span: a.to[1] - c.start[1], rise: a.rise };
  }
  return null;
}

/** fu 364 (free curves spec F3): a Free curve — the Arch's placement with offsets instead of a rise: each offset's `at` is a
 *  station from `from`'s end of `along` (as `start` is), strictly between `start` and `start + span` and increasing; its
 *  `depth` is how far in from the `side` edge the batten passes there (> 0). */
interface FreeOffset { at: number; depth: number }
export interface FreeFields { through: Dimension; along: Dimension; side: CutFrom; from: CutFrom; start: number; span: number; offsets: FreeOffset[] }
export const FREE_OFFSETS_MAX = 8;

/** The ONE writer of a Free curve: `[spline to the span's end through the offsets, line back to the start]`, the Arch's shape. */
export function freeCurve(f: FreeFields): Omit<CurveCut, 'id'> {
  const [u] = uvDims(f.through);
  const end = f.start + f.span;
  if (f.along === u) {
    return { through: f.through, uFrom: f.from, vFrom: f.side, start: [f.start, 0],
      segments: [{ type: 'spline', to: [end, 0], through: f.offsets.map((o) => [o.at, o.depth] as [number, number]) }, { type: 'line', to: [f.start, 0] }] };
  }
  return { through: f.through, uFrom: f.side, vFrom: f.from, start: [0, f.start],
    segments: [{ type: 'spline', to: [0, end], through: f.offsets.map((o) => [o.depth, o.at] as [number, number]) }, { type: 'line', to: [0, f.start] }] };
}

/** The ONE reader of a Free curve; null for any other stored form (the row then shows the bench line and Remove). */
export function freeFields(c: Omit<CurveCut, 'id'>): FreeFields | null {
  if (c.segments.length !== 2) return null;
  const [s, l] = c.segments as [CurveSegment, CurveSegment];
  if (s.type !== 'spline' || l.type !== 'line' || l.to[0] !== c.start[0] || l.to[1] !== c.start[1]) return null;
  if (s.through.length === 0 || s.through.length > FREE_OFFSETS_MAX) return null;
  const [u, v] = uvDims(c.through);
  const read = (k: 0 | 1, along: Dimension, side: CutFrom, from: CutFrom): FreeFields | null => {
    const j = k === 0 ? 1 : 0;
    if (c.start[j] !== 0 || s.to[j] !== 0 || !(s.to[k] > c.start[k])) return null;
    const offsets = s.through.map((p) => ({ at: p[k], depth: p[j] }));
    let last = c.start[k];
    for (const o of offsets) { if (!(o.at > last) || !(o.depth > 0)) return null; last = o.at; }
    if (!(s.to[k] > last)) return null;
    return { through: c.through, along, side, from, start: c.start[k], span: s.to[k] - c.start[k], offsets };
  };
  return read(0, u, c.vFrom, c.uFrom) ?? read(1, v, c.uFrom, c.vFrom);
}

/** fu 1146 (b) (handholds spec H1, H2): a slot with round ends cut right through `through`. Its length runs along `along`;
 *  its centre is `at` from `from`'s end of `along` and `inset` from the `side` side of the other in-face dimension; `length`
 *  is end to end, `width` across (the ends' radius is width / 2, derived). Length > width > 0. */
export interface HandholdFields { through: Dimension; along: Dimension; from: CutFrom; side: CutFrom; at: number; inset: number; length: number; width: number }

/** THE ONE writer of a handhold: `[line, arc, line, arc]`, the straight sides along `along`, each arc a half circle bowing
 *  OUTWARD. The winding is the trap (measured: arcs bowing inward build a rectangle with two half-round bites, no fault): with
 *  `along` as u the loop runs counter-clockwise and outward is RIGHT of travel; with `along` as v the coordinates swap, the
 *  loop runs clockwise and outward is LEFT. */
export function handholdCurve(f: HandholdFields): Omit<CurveCut, 'id'> {
  const [u] = uvDims(f.through);
  const h = (f.length - f.width) / 2, r = f.width / 2;
  const a0 = f.at - h, a1 = f.at + h, c0 = f.inset - r, c1 = f.inset + r;
  if (f.along === u) {
    return { through: f.through, uFrom: f.from, vFrom: f.side, start: [a0, c0], segments: [
      { type: 'line', to: [a1, c0] }, { type: 'arc', to: [a1, c1], side: 'right', rise: r },
      { type: 'line', to: [a0, c1] }, { type: 'arc', to: [a0, c0], side: 'right', rise: r }] };
  }
  return { through: f.through, uFrom: f.side, vFrom: f.from, start: [c0, a0], segments: [
    { type: 'line', to: [c0, a1] }, { type: 'arc', to: [c1, a1], side: 'left', rise: r },
    { type: 'line', to: [c1, a0] }, { type: 'arc', to: [c0, a0], side: 'left', rise: r }] };
}

/** THE ONE reader of a handhold: the writer's exact form (within `CURVE_EPS`), else null. */
export function handholdFields(c: Omit<CurveCut, 'id'>): HandholdFields | null {
  if (c.segments.length !== 4) return null;
  const [l1, a1, l2, a2] = c.segments as [CurveSegment, CurveSegment, CurveSegment, CurveSegment];
  if (l1.type !== 'line' || a1.type !== 'arc' || l2.type !== 'line' || a2.type !== 'arc') return null;
  const [u, v] = uvDims(c.through);
  const onU = c.start[1] === l1.to[1];
  // k: the coordinate along `along`; j: the one across.
  const k = onU ? 0 : 1, j = onU ? 1 : 0;
  const s = c.start;
  const width = a1.to[j] - s[j], length = l1.to[k] - s[k] + width, r = width / 2;
  if (!(width > 0) || !(length > width)) return null;
  const f: HandholdFields = { through: c.through, along: onU ? u : v, from: onU ? c.uFrom : c.vFrom, side: onU ? c.vFrom : c.uFrom,
    at: (s[k] + l1.to[k]) / 2, inset: s[j] + r, length, width };
  const w = handholdCurve(f);
  const near = (p: readonly number[], q: readonly number[]) => Math.abs(p[0]! - q[0]!) <= CURVE_EPS && Math.abs(p[1]! - q[1]!) <= CURVE_EPS;
  if (!near(w.start, c.start)) return null;
  for (let i = 0; i < 4; i += 1) {
    const x = w.segments[i]!, y = c.segments[i]!;
    if (x.type !== y.type || !near(x.to, y.to)) return null;
    if (x.type === 'arc' && y.type === 'arc' && (x.side !== y.side || y.rise === undefined || Math.abs(y.rise - r) > CURVE_EPS)) return null;
  }
  return f;
}

/** fu 1150 (c) (cut-outs spec C1, C2): an opening with ROUNDED CORNERS — a rounded rectangle — through `through` (or, with
 *  `recess`, routed to a depth: a pocket). Its `length` runs along `along`, its `width` across; its centre is `at` from `from`'s
 *  end of `along` and `inset` from the `side` side of the other in-face dimension; `radius` is each corner's. Length and width
 *  are free of each other; `cutoutFits` bounds the radius. */
export interface CutoutFields extends HandholdFields { radius: number }

/** THE ONE bound on a cut-out (spec C2, C5): a radius above zero and every straight side longer than `CURVE_EPS`. The row, the
 *  reader and so the loader all use it, so nothing the row accepts is dropped on load. */
export const cutoutFits = (f: Pick<CutoutFields, 'length' | 'width' | 'radius'>): boolean =>
  // fu 1154 (a) (square corners spec S2): a radius of exactly 0 is square corners; a sliver above it is no corner at all.
  (f.radius === 0 || f.radius > CURVE_EPS) && f.length - 2 * f.radius > CURVE_EPS && f.width - 2 * f.radius > CURVE_EPS;

/** THE ONE writer of a cut-out (spec C1): `[line, arc] × 4`, the first line along `along` at the `side` edge's near side, each
 *  arc a quarter circle stored by `radius`, bowing OUTWARD by the handhold's winding rule (`right` with `along` as u, `left`
 *  with `along` as v; measured on every through and along, `cutouts.test.ts`). */
export function cutoutCurve(f: CutoutFields): Omit<CurveCut, 'id'> {
  const [u] = uvDims(f.through);
  const r = f.radius;
  const a0 = f.at - f.length / 2, a1 = f.at + f.length / 2, c0 = f.inset - f.width / 2, c1 = f.inset + f.width / 2;
  const onU = f.along === u;
  const side: 'left' | 'right' = onU ? 'right' : 'left';
  // (along, across) → stored (u, v).
  const p = (a: number, c: number): [number, number] => (onU ? [a, c] : [c, a]);
  // fu 1154 (a) (square corners spec S1): square corners are the four lines alone, never a zero-length arc.
  if (r === 0) return { through: f.through, uFrom: onU ? f.from : f.side, vFrom: onU ? f.side : f.from, start: p(a0, c0), segments: [
    { type: 'line', to: p(a1, c0) }, { type: 'line', to: p(a1, c1) }, { type: 'line', to: p(a0, c1) }, { type: 'line', to: p(a0, c0) }] };
  return { through: f.through, uFrom: onU ? f.from : f.side, vFrom: onU ? f.side : f.from, start: p(a0 + r, c0), segments: [
    { type: 'line', to: p(a1 - r, c0) }, { type: 'arc', to: p(a1, c0 + r), side, radius: r },
    { type: 'line', to: p(a1, c1 - r) }, { type: 'arc', to: p(a1 - r, c1), side, radius: r },
    { type: 'line', to: p(a0 + r, c1) }, { type: 'arc', to: p(a0, c1 - r), side, radius: r },
    { type: 'line', to: p(a0, c0 + r) }, { type: 'arc', to: p(a0 + r, c0), side, radius: r }] };
}

/** THE ONE reader of a cut-out: the writer's exact form (within `CURVE_EPS`) inside `cutoutFits`, else null. */
export function cutoutFields(c: Omit<CurveCut, 'id'>): CutoutFields | null {
  if (c.segments.length === 4) return squareCutoutFields(c);
  if (c.segments.length !== 8) return null;
  const segs = c.segments;
  for (let i = 0; i < 8; i += 1) if (segs[i]!.type !== (i % 2 === 0 ? 'line' : 'arc')) return null;
  const a1s = segs[1]!;
  if (a1s.type !== 'arc' || a1s.radius === undefined) return null;
  const r = a1s.radius;
  const [u, v] = uvDims(c.through);
  const s = c.start, l1 = segs[0]!.to, l2 = segs[2]!.to;
  const onU = s[1] === l1[1];
  const k = onU ? 0 : 1, j = onU ? 1 : 0;
  const a0 = s[k] - r, a1 = l1[k] + r, c0 = s[j], c1 = l2[j] + r;
  const f: CutoutFields = { through: c.through, along: onU ? u : v, from: onU ? c.uFrom : c.vFrom, side: onU ? c.vFrom : c.uFrom,
    at: (a0 + a1) / 2, inset: (c0 + c1) / 2, length: a1 - a0, width: c1 - c0, radius: r };
  if (!cutoutFits(f)) return null;
  const w = cutoutCurve(f);
  const near = (p: readonly number[], q: readonly number[]) => Math.abs(p[0]! - q[0]!) <= CURVE_EPS && Math.abs(p[1]! - q[1]!) <= CURVE_EPS;
  if (!near(w.start, s)) return null;
  for (let i = 0; i < 8; i += 1) {
    const x = w.segments[i]!, y = segs[i]!;
    if (x.type !== y.type || !near(x.to, y.to)) return null;
    if (x.type === 'arc' && y.type === 'arc' && (x.side !== y.side || y.radius === undefined || Math.abs(y.radius - r) > CURVE_EPS)) return null;
  }
  return f;
}

/** fu 1154 (a) (square corners spec S1): `cutoutFields`' reading of the four-line form, the writer's exact form (within
 *  `CURVE_EPS`) inside `cutoutFits`, else null. */
function squareCutoutFields(c: Omit<CurveCut, 'id'>): CutoutFields | null {
  const segs = c.segments;
  if (segs.some((s) => s.type !== 'line')) return null;
  const [u, v] = uvDims(c.through);
  const s = c.start, l1 = segs[0]!.to, l2 = segs[1]!.to;
  const onU = s[1] === l1[1];
  const k = onU ? 0 : 1, j = onU ? 1 : 0;
  const a0 = s[k], a1 = l1[k], c0 = s[j], c1 = l2[j];
  const f: CutoutFields = { through: c.through, along: onU ? u : v, from: onU ? c.uFrom : c.vFrom, side: onU ? c.vFrom : c.uFrom,
    at: (a0 + a1) / 2, inset: (c0 + c1) / 2, length: a1 - a0, width: c1 - c0, radius: 0 };
  if (!cutoutFits(f)) return null;
  const w = cutoutCurve(f);
  const near = (p: readonly number[], q: readonly number[]) => Math.abs(p[0]! - q[0]!) <= CURVE_EPS && Math.abs(p[1]! - q[1]!) <= CURVE_EPS;
  // The start is the writer's by construction (a0, c0 are read from it), so the four ends decide (the last one closes on it).
  for (let i = 0; i < 4; i += 1) if (!near(w.segments[i]!.to, segs[i]!.to)) return null;
  return f;
}

/** fu 366 (compound curves spec C1, C3): an Arch's, a Half-round notch's or a Free curve's TRACE on the next face — the same
 *  curve reflected across the plane where the part's two cross dimensions swap: `through` and the curve's edge dimension trade
 *  places; `along`, `side`, `from`, `start`, `span` and the rise or the offsets are kept (so the twin meets the curve at the same
 *  corner, a cabriole's knee). `across` puts it on the other side (the other diagonal; `tracedTwin` only). Written through the
 *  kinds' own writers; null for any other kind (a Bow or a corner places itself). */
export function tracedCurve(c: Omit<CurveCut, 'id'>, across = false): Omit<CurveCut, 'id'> | null {
  const next = (along: Dimension): Dimension => uvDims(c.through).find((d) => d !== along)!;
  const flip = (s: CutFrom): CutFrom => (across ? (s === 'min' ? 'max' : 'min') : s);
  const a = archFields(c);
  if (a) return archCurve({ ...a, through: next(a.along), side: flip(a.side) });
  const fr = freeFields(c);
  return fr ? freeCurve({ ...fr, through: next(fr.along), side: flip(fr.side) }) : null;
}

/** The part's curve that is `c`'s trace EXACTLY (`sameCurve`, inv 40's field table), never `c` itself; undefined when none.
 *  Either diagonal (spec C5): the trace as written, or (`across`) the trace on the OTHER side — a leg mirrored along one of its
 *  cross dimensions flips one curve's side and not its twin's (inv 44's flag flips), and the pair still meets at one corner.
 *  The trace as written is preferred. */
export function tracedTwin(board: Pick<Board, 'curves'>, c: CurveCut): CurveCut | undefined {
  const others = board.curves.filter((x) => x !== c && x.id !== c.id);
  for (const across of [false, true]) {
    const t = tracedCurve(c, across);
    if (!t) return undefined;
    const hit = others.find((x) => sameCurve(x, t));
    if (hit) return hit;
  }
  return undefined;
}

/** An Arch's Free curve (F3): offsets at its quarter stations, 3/4 of its rise, its rise, 3/4 of its rise. */
const freeOfArch = (a: ArchFields): FreeFields => ({ through: a.through, along: a.along, side: a.side, from: a.from, start: a.start, span: a.span,
  offsets: [{ at: a.start + a.span / 4, depth: 0.75 * a.rise }, { at: a.start + a.span / 2, depth: a.rise }, { at: a.start + (3 * a.span) / 4, depth: 0.75 * a.rise }] });

/** A Bow's fields. `from` (fu 877 F3) is present whenever the stored flag on `along` is max: a mirror (`mirrorCurveCut`) flips
 *  the flag, so a MAX-measured Bow is the same wood as a MIN-measured one only mirrored, and `bowCurve` writes the flag back so
 *  an edit keeps the stored flag. `from: 'max'` is read at ANY start or span (fu 417). `start` (fu 417) is the offset from the
 *  stored end, along `along`, present only when non-zero (a Bow joinery shifted off the stored end, `rebaseCurves`); the
 *  across coordinate stays 0. Never on a design form, never a control: a Bow is always placed from MIN. */
export interface BowFields { through: Dimension; along: Dimension; side: CutFrom; span: number; rise: number; from?: 'max'; start?: number }

/** A Bow of the `side` edge along `along`, over `span` from that dimension's MIN end (P2: written at the edge length), or its
 *  MAX end when `from` says so, bowing `rise` into the waste: the edge's middle stays, its ends come in by `rise`. A `start`
 *  (fu 417; non-zero, absent otherwise) offsets every coordinate along `along` by it: the Bow runs `start` to `start + span`. */
export function bowCurve(f: BowFields): Omit<CurveCut, 'id'> {
  const [u] = uvDims(f.through);
  const { span: s, rise: h } = f;
  const end: CutFrom = f.from ?? 'min';
  const s0 = f.start ?? 0;
  const e = s0 + s;
  if (f.along === u) {
    return { through: f.through, uFrom: end, vFrom: f.side, start: [s0, 0],
      segments: [{ type: 'line', to: [s0, h] }, { type: 'arc', to: [e, h], side: 'right', rise: h }, { type: 'line', to: [e, 0] }, { type: 'line', to: [s0, 0] }] };
  }
  return { through: f.through, uFrom: f.side, vFrom: end, start: [0, s0],
    segments: [{ type: 'line', to: [h, s0] }, { type: 'arc', to: [h, e], side: 'left', rise: h }, { type: 'line', to: [0, e] }, { type: 'line', to: [0, s0] }] };
}

/** The Bow `c` is on part `b`, or null: the four-segment shape at any `start` along `along` (fu 417), from either end. A
 *  non-zero start is written `start`; the shape checks are exact, each `to` measured against the stored start (a shift is one
 *  addition per number, so they agree to the bit). `b` is unused now (a MAX-measured Bow short of the edge used to need it); it
 *  stays so the callers and the signature do not change. */
export function bowFields(c: Omit<CurveCut, 'id'>, _b: Pick<Board, Dimension>): BowFields | null {
  if (c.segments.length !== 4) return null;
  const [l1, a, l2, l3] = c.segments as [CurveSegment, CurveSegment, CurveSegment, CurveSegment];
  if (l1.type !== 'line' || a.type !== 'arc' || a.rise === undefined || l2.type !== 'line' || l3.type !== 'line') return null;
  if (l3.to[0] !== c.start[0] || l3.to[1] !== c.start[1]) return null;
  const [u, v] = uvDims(c.through);
  const h = a.rise;
  const [s0, s1] = c.start;
  if (s1 === 0 && s0 >= 0 && a.side === 'right' && l1.to[0] === s0 && l1.to[1] === h && a.to[1] === h && l2.to[0] === a.to[0] && l2.to[1] === 0 && a.to[0] > s0) {
    return { through: c.through, along: u, side: c.vFrom, span: a.to[0] - s0, rise: h, ...(c.uFrom === 'max' ? { from: 'max' as const } : {}), ...(s0 !== 0 ? { start: s0 } : {}) };
  }
  if (s0 === 0 && s1 >= 0 && a.side === 'left' && l1.to[1] === s1 && l1.to[0] === h && a.to[0] === h && l2.to[1] === a.to[1] && l2.to[0] === 0 && a.to[1] > s1) {
    return { through: c.through, along: v, side: c.uFrom, span: a.to[1] - s1, rise: h, ...(c.vFrom === 'max' ? { from: 'max' as const } : {}), ...(s1 !== 0 ? { start: s1 } : {}) };
  }
  return null;
}

/** A Rounded corner's fields. `start` (fu 417) is present only when non-zero: the corner's offset from the stored end along
 *  `dim` (one of u or v; the corner point stays on the other edge). */
export interface CornerFields { through: Dimension; uFrom: CutFrom; vFrom: CutFrom; radius: number; start?: { dim: Dimension; at: number } }

/** The corner at (`uFrom`, `vFrom`) rounded to `radius` — a quarter circle tangent to both sides; with a `start` (fu 417), the
 *  same corner shifted `at` along `dim` (the line end is `at + radius` as one addition, as `cornerFields` reads it). */
export function cornerCurve(f: CornerFields): Omit<CurveCut, 'id'> {
  const r = f.radius;
  if (f.start) {
    const [u] = uvDims(f.through);
    const { dim, at } = f.start;
    if (dim === u) {
      return { through: f.through, uFrom: f.uFrom, vFrom: f.vFrom, start: [at, 0],
        segments: [{ type: 'line', to: [at + r, 0] }, { type: 'arc', to: [at, r], side: 'left', radius: r }, { type: 'line', to: [at, 0] }] };
    }
    return { through: f.through, uFrom: f.uFrom, vFrom: f.vFrom, start: [0, at],
      segments: [{ type: 'line', to: [r, at] }, { type: 'arc', to: [0, at + r], side: 'left', radius: r }, { type: 'line', to: [0, at] }] };
  }
  return { through: f.through, uFrom: f.uFrom, vFrom: f.vFrom, start: [0, 0],
    segments: [{ type: 'line', to: [r, 0] }, { type: 'arc', to: [0, r], side: 'left', radius: r }, { type: 'line', to: [0, 0] }] };
}

/** The corner `c` is, or null: the quarter circle at the stored corner, or (fu 417) shifted along u OR v (exactly one non-zero).
 *  A shifted one's line end is `start + r` as one addition, so its radius agrees with the arc's within `CURVE_EPS`, not to the bit;
 *  an unshifted one is read exactly, as ever. */
export function cornerFields(c: Omit<CurveCut, 'id'>): CornerFields | null {
  if (c.segments.length !== 3) return null;
  const [l1, a, l2] = c.segments as [CurveSegment, CurveSegment, CurveSegment];
  if (l1.type !== 'line' || a.type !== 'arc' || a.radius === undefined || l2.type !== 'line' || a.side !== 'left') return null;
  const r = a.radius;
  const [s0, s1] = c.start;
  if (s0 === 0 && s1 === 0) {
    if (l1.to[0] !== r || l1.to[1] !== 0 || a.to[0] !== 0 || a.to[1] !== r || l2.to[0] !== 0 || l2.to[1] !== 0) return null;
    return { through: c.through, uFrom: c.uFrom, vFrom: c.vFrom, radius: r };
  }
  if ((s0 !== 0) === (s1 !== 0) || s0 < 0 || s1 < 0) return null;
  const [u, v] = uvDims(c.through);
  const near = (x: number, y: number) => Math.abs(x - y) <= CURVE_EPS;
  const ok = s0 !== 0
    ? l1.to[1] === 0 && near(l1.to[0], s0 + r) && a.to[0] === s0 && near(a.to[1], r) && l2.to[0] === s0 && l2.to[1] === 0
    : l1.to[0] === r && near(l1.to[1], s1) && a.to[0] === 0 && near(a.to[1], s1 + r) && l2.to[0] === 0 && l2.to[1] === s1;
  if (!ok) return null;
  return { through: c.through, uFrom: c.uFrom, vFrom: c.vFrom, radius: r, start: s0 !== 0 ? { dim: u, at: s0 } : { dim: v, at: s1 } };
}

// ── Presets (spec §8): the Properties menu's defaults, through the canonical writers above. Each rule is written once,
//    at a PLACEMENT (presets-batch spec §4), so a kind change (`curveAs`) and the menu share it; the menu's placement is
//    `PRESET`, which reproduces the curves round's presets byte for byte.

/** Where a curve sits: cut through `through`, on the `side` edge of the in-face dimension that is not `along`, measured
 *  from `along`'s `from` end. */
export interface CurvePlacement { through: Dimension; along: Dimension; side: CutFrom; from: CutFrom }
const PRESET: CurvePlacement = { through: 'thickness', along: 'length', side: 'min', from: 'min' };
const otherOf = (p: CurvePlacement): Dimension => uvDims(p.through).find((d) => d !== p.along)!;

/** Arch: 3" in from each `along` end, rise min(1-1/2", ¼ of the other dimension). Null when no span is left. */
function archAt(b: Pick<Board, Dimension>, p: CurvePlacement): Omit<CurveCut, 'id'> | null {
  const span = b[p.along] - 6;
  if (span <= 0) return null;
  return archCurve({ ...p, start: 3, span, rise: Math.min(1.5, b[otherOf(p)] / 4) });
}
/** Half-round notch: 2" wide (rise 1), centred along `along`. Null when `along` is under 2". */
function notchAt(b: Pick<Board, Dimension>, p: CurvePlacement): Omit<CurveCut, 'id'> | null {
  if (b[p.along] < 2) return null;
  return archCurve({ ...p, start: b[p.along] / 2 - 1, span: 2, rise: 1 });
}
/** Bow: the whole `side` edge, rise min(1/2", ¼ of the other dimension) (P2: written at the edge's length). */
function bowAt(b: Pick<Board, Dimension>, p: CurvePlacement): Omit<CurveCut, 'id'> {
  return bowCurve({ through: p.through, along: p.along, side: p.side, span: b[p.along], rise: Math.min(0.5, b[otherOf(p)] / 4) });
}
const cornerRadius = (b: Pick<Board, Dimension>, through: Dimension) => { const [u, v] = uvDims(through); return Math.min(1, Math.min(b[u], b[v]) / 4); };
/** Rounded corner: the corner at `along`'s `from` end and the other dimension's `side`. */
function cornerAt(b: Pick<Board, Dimension>, p: CurvePlacement): Omit<CurveCut, 'id'> {
  const [u] = uvDims(p.through);
  const onU = p.along === u;
  return cornerCurve({ through: p.through, uFrom: onU ? p.from : p.side, vFrom: onU ? p.side : p.from, radius: cornerRadius(b, p.through) });
}

/** "Arch": through the thickness, on the min side of the in-face dimension that is not the length, 3" in from each
 *  length end, rise min(1-1/2", ¼ of that dimension). Null when no span is left. */
export function defaultArch(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> | null { return archAt(b, PRESET); }
/** fu 364 (F3) "Free curve": the Arch preset's placement and span, offsets at its quarter stations (3/4 rise, rise, 3/4 rise). */
export function defaultFree(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> | null { const a = archAt(b, PRESET); return a ? freeCurve(freeOfArch(archFields(a)!)) : null; }
/** fu 1146 (b) (handholds spec H5) "Handhold": through the thickness, along the length, centred on the face; 4" × 1" narrowed to
 *  fit (length at most half the length, width at most a third of the width). Null when it cannot be longer than it is wide. */
export function defaultHandhold(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> | null {
  const length = Math.min(4, b.length / 2), width = Math.min(1, b.width / 3);
  if (!(length > width)) return null;
  return handholdCurve({ through: 'thickness', along: 'length', from: 'min', side: 'min', at: b.length / 2, inset: b.width / 2, length, width });
}
/** fu 365 (recesses spec R10) "Recess": the Handhold preset's slot, min(1/4", thickness / 3) deep in the thickness max face. */
export function defaultRecess(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> | null {
  const c = defaultHandhold(b);
  return c ? { ...c, recess: { face: 'max', depth: Math.min(0.25, b.thickness / 3) } } : null;
}
/** fu 1150 (c) (cut-outs spec C6) "Cut-out": a rounded rectangle through the thickness, along the length, centred; at most 4"
 *  long (half the part's length) and 2" wide (a third of its width), corners 1/4" (at most a quarter of the shorter side). */
export function defaultCutout(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> | null {
  const length = Math.min(4, b.length / 2), width = Math.min(2, b.width / 3);
  const f: CutoutFields = { through: 'thickness', along: 'length', from: 'min', side: 'min', at: b.length / 2, inset: b.width / 2, length, width, radius: Math.min(0.25, Math.min(length, width) / 4) };
  return cutoutFits(f) ? cutoutCurve(f) : null;
}
/** fu 1150 (c) (cut-outs spec C6) "Pocket": the Cut-out preset routed to the Recess preset's depth in the thickness max face. */
export function defaultPocket(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> | null {
  const c = defaultCutout(b);
  return c ? { ...c, recess: { face: 'max', depth: Math.min(0.25, b.thickness / 3) } } : null;
}
/** "Half-round notch": 2" wide (rise 1), centred along the length. Null on a part under 2" long. */
export function defaultNotch(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> | null { return notchAt(b, PRESET); }
/** "Bow": the whole width min side, rise min(1/2", ¼ of the width) (P2: written at the edge's length). */
export function defaultBow(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> { return bowAt(b, PRESET); }
/** "Rounded corner": the length-min / width-min corner. */
export function defaultCorner(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> { return cornerAt(b, PRESET); }
/** "Rounded corners": all four, one undo entry (the store's addCurves takes them together). */
export function defaultCorners(b: Pick<Board, Dimension>): Omit<CurveCut, 'id'>[] {
  const r = cornerRadius(b, 'thickness');
  return (['min', 'max'] as const).flatMap((uf) => (['min', 'max'] as const).map((vf) => cornerCurve({ through: 'thickness', uFrom: uf, vFrom: vf, radius: r })));
}

export type CurveKind = 'arch' | 'bow' | 'corner' | 'free' | 'handhold' | 'recess' | 'cutout' | 'pocket';
export function deriveCurveKind(c: Omit<CurveCut, 'id'>, b: Pick<Board, Dimension>): CurveKind | null {
  return archFields(c) ? 'arch' : bowFields(c, b) ? 'bow' : cornerFields(c) ? 'corner' : freeFields(c) ? 'free' : handholdFields(c) ? (c.recess ? 'recess' : 'handhold') : cutoutFields(c) ? (c.recess ? 'pocket' : 'cutout') : null;
}

/** The kinds a curve row's Kind select offers (fu 367); a notch is an Arch at rise = span / 2 exactly (the row's label rule). */
export type CurveKindChoice = 'arch' | 'notch' | 'bow' | 'corner' | 'free';
export function curveKindChoice(c: Omit<CurveCut, 'id'>, b: Pick<Board, Dimension>): CurveKindChoice | null {
  const a = archFields(c);
  if (a) return a.rise === a.span / 2 ? 'notch' : 'arch';
  return bowFields(c, b) ? 'bow' : cornerFields(c) ? 'corner' : freeFields(c) ? 'free' : null;
}

/** A representable curve's placement (presets-batch spec §4): an Arch's own; a Bow's from its stored end (the min end, or
 *  a mirrored whole-edge Bow's max, fu 877 F3); a corner's u as `along`, its v flag as `side`, its u flag as `from`. Read off
 *  STORED flags, never re-derived (inv 44). */
export function curvePlacement(c: Omit<CurveCut, 'id'>, b: Pick<Board, Dimension>): CurvePlacement | null {
  const a = archFields(c);
  if (a) return { through: a.through, along: a.along, side: a.side, from: a.from };
  const w = bowFields(c, b);
  if (w) return { through: w.through, along: w.along, side: w.side, from: w.from ?? 'min' };
  const k = cornerFields(c);
  if (k) return { through: k.through, along: uvDims(k.through)[0], side: k.vFrom, from: k.uFrom };
  const fr = freeFields(c);
  if (fr) return { through: fr.through, along: fr.along, side: fr.side, from: fr.from };
  return null;
}

/** `c` rewritten as `kind` (fu 367, presets-batch spec §4): placement kept, sizes from the kind's preset rule — except
 *  Arch ↔ Half-round notch, which keeps start and span (notch rise = span / 2, arch rise = span / 4). The same kind is `c`
 *  itself. Null when `c` is unrepresentable or the target cannot be built here. Decides no fault: the row judges it. */
export function curveAs(kind: CurveKindChoice, c: Omit<CurveCut, 'id'>, b: Pick<Board, Dimension>): Omit<CurveCut, 'id'> | null {
  const p = curvePlacement(c, b);
  if (!p) return null;
  if (curveKindChoice(c, b) === kind) return c;
  const a = archFields(c);
  // fu 364 (F3): Arch ↔ Free curve keeps start and span: an Arch's offsets at its quarter stations, a Free curve's Arch at its
  // deepest offset (held to a half circle).
  const fr = freeFields(c);
  if (kind === 'free') { const arch = a ? archFields(archCurve({ ...a, rise: Math.min(a.rise, a.span / 2) })) : archFields(archAt(b, p) ?? c); return arch ? freeCurve(freeOfArch(arch)) : null; }
  if (fr && (kind === 'arch' || kind === 'notch')) {
    const rise = kind === 'notch' ? fr.span / 2 : Math.min(fr.span / 2, Math.max(...fr.offsets.map((o) => o.depth)));
    return archCurve({ through: fr.through, along: fr.along, side: fr.side, from: fr.from, start: fr.start, span: fr.span, rise });
  }
  if (kind === 'arch') return a ? archCurve({ ...a, rise: a.span / 4 }) : archAt(b, p);
  if (kind === 'notch') return a ? archCurve({ ...a, rise: a.span / 2 }) : notchAt(b, p);
  if (kind === 'bow') return bowAt(b, p);
  return cornerAt(b, p);
}

/** A curve kind in words for a fault ("hole 3 runs into the arch"); null is a curve no preset describes. Lives here, not in
 *  curveText.ts, which imports holeText (an import cycle otherwise). */
export const curveKindWord = (k: CurveKind | null) => (k === 'arch' ? 'the arch' : k === 'bow' ? 'the bow' : k === 'corner' ? 'the rounded corner' : k === 'free' ? 'the free curve' : k === 'handhold' ? 'the handhold' : k === 'recess' ? 'the recess' : k === 'cutout' ? 'the cut-out' : k === 'pocket' ? 'the pocket' : 'a curve cut');

const flipFrom = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A curve reflected along dimension `d` (inv 44): a FLAG FLIP, never arithmetic on coordinates — `uFrom` when u is `d`,
 *  `vFrom` when v is, nothing when `d` is `through` (the cut runs right through it). `side` is defined on stored numbers,
 *  which do not change, so it is untouched; `localSegments` flips it where the mapping reflects. Its own inverse. */
export function mirrorCurveCut(c: CurveCut, d: Dimension): CurveCut {
  // fu 365 (recesses spec R12, inv 44): along `through` only a recess has a side to flip.
  if (d === c.through) return c.recess ? { ...c, recess: { ...c.recess, face: flipFrom(c.recess.face) } } : c;
  const [u] = uvDims(c.through);
  return d === u ? { ...c, uFrom: flipFrom(c.uFrom) } : { ...c, vFrom: flipFrom(c.vFrom) };
}
