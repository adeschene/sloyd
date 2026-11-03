import type { BandType, Board, CutFrom, Dimension, Mortise, Region } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { acrossOf, bitVector, withinTiltBound } from './holeTilt';
import { boardHoles, holeEnvelope, HOLE_EPS, PRISM_EPS, prismTouches, type Hole, type Plane } from './holes';
import { stockChecks } from './holeFaults';
import { bandRegions, featureMeetsBox, shapedFeatures } from './featureRegions';
import { dovetailZones } from './dovetails';
import { fingerJointZones } from './boxJoints';
import { tenonsOf, tenonZone } from './roundTenons';

/**
 * Every field of `Mortise` that decides "same mortise": all but `id` (apron tenons spec §3.3). A TABLE CHECKED AGAINST THE
 * TYPE (invariant 40's pattern): a new `Mortise` field fails `tsc` here until it is listed.
 */
export const MORTISE_FIELDS = {
  face: true, from: true, along: true, alongFrom: true, station: true, acrossFrom: true, inset: true,
  long: true, short: true, depth: true, through: true, haunchSide: true, haunchLong: true, haunchDepth: true, tiltAlong: true, tiltAcross: true, twist: true,
} as const satisfies Record<Exclude<keyof Mortise, 'id'>, true>;

const KEYS = Object.keys(MORTISE_FIELDS) as (keyof typeof MORTISE_FIELDS)[];
/** Schema 37's positional form; `through` and the haunch group are appended BY NAME only when present (inv 40, the head precedent). */
const OPTIONAL_KEYS = ['through', 'haunchSide', 'haunchLong', 'haunchDepth'] as const;
const BASE_KEYS = KEYS.filter((k): k is Exclude<typeof k, (typeof OPTIONAL_KEYS)[number]> => !(OPTIONAL_KEYS as readonly string[]).includes(k));

/** One mortise's comparable values as a string, exact: `String()` round-trips a double, `-0` is told apart from 0, and an
 *  absent optional reads `undefined` (told apart from every number). */
export function mortiseValues(m: Omit<Mortise, 'id'>): string {
  const text = (v: unknown) => (typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v));
  return [...BASE_KEYS.map((k) => text(m[k])), ...OPTIONAL_KEYS.filter((k) => (k === 'through' ? m.through : m[k] !== undefined)).map((k) => `${k}=${text(m[k])}`)].join('|');
}

/** Exact equality on every MORTISE_FIELDS field (stored values, invariant 18). */
export function sameMortise(a: Omit<Mortise, 'id'>, b: Omit<Mortise, 'id'>): boolean {
  return mortiseValues(a) === mortiseValues(b);
}

/** Whether the mortise is stepped (schema 38; the group is all-or-none, so one key tells). */
export function hasStep(m: Pick<Mortise, 'haunchSide'>): boolean {
  return m.haunchSide !== undefined;
}

/** A copy that is not the same object, so no two parts ever hold one mortise. */
export function copyMortise(m: Mortise): Mortise {
  return { ...m };
}

const NONE: readonly Mortise[] = [];

/** The part's mortises in stored order; an absent key reads as none. */
export function mortisesOf(b: Pick<Board, 'mortises'>): readonly Mortise[] {
  return b.mortises ?? NONE;
}

export function hasMortises(b: Pick<Board, 'mortises'>): boolean {
  return (b.mortises?.length ?? 0) > 0;
}

/** The part with these mortises. An empty list REMOVES the key (never `[]`, never `undefined`). */
export function withMortises<B extends Pick<Board, 'mortises'>>(b: B, ms: readonly Mortise[]): B {
  const { mortises: _drop, ...rest } = b;
  if (ms.length === 0) return rest as B;
  return { ...rest, mortises: [...ms] } as B;
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A mortise reflected along dimension `d` (apron tenons spec §3.3, inv 44): the flag of `d`'s role flips (`from` if `d` is
 *  the face, `alongFrom` if it is `along`, else `acrossFrom`). Every number stays: the slopes and the twist are flag-relative.
 *  `haunchSide` is flag-relative too and NEVER flips: a reflection maps the frame's `long` to the new frame's `long` (the σ argument
 *  below), so the step stays at the same end; `stepCentre`'s mirror test pins it. Its own inverse. */
export function mirrorMortise(m: Mortise, d: Dimension): Mortise {
  if (d === m.face) return { ...m, from: flip(m.from) };
  if (d === m.along) return { ...m, alongFrom: flip(m.alongFrom) };
  return { ...m, acrossFrom: flip(m.acrossFrom) };
}

/** Mortises reflected along `d`; the SAME array when empty. */
export function mirrorMortises(ms: Mortise[], d: Dimension): Mortise[] {
  return ms.length === 0 ? ms : ms.map((m) => mirrorMortise(m, d));
}

/**
 * A part's mortises lowered back through ONE mirror along `d` (treeEdit's lowerTenons, inv 44, 46): `mirrorMortises`, its own
 * inverse; a mortise equal to the stored one with the same id maps back to THAT object, and when all are reused, the stored
 * array. A draft with none adds no key.
 */
export function lowerMortises(stored: Mortise[] | undefined, draft: Pick<Board, 'mortises'>, d: Dimension): { mortises?: Mortise[] } {
  if (!draft.mortises || draft.mortises.length === 0) return {};
  const byId = new Map((stored ?? []).map((m) => [m.id, m]));
  const out = mirrorMortises(draft.mortises, d).map((m) => {
    const s = byId.get(m.id);
    return s && sameMortise(s, m) ? s : m;
  });
  return { mortises: stored && out.length === stored.length && out.every((m, i) => m === stored[i]) ? stored : out };
}

/*
 * ---- Geometry (apron tenons spec §3.3) ----
 * Board-local `[length, width, thickness]` throughout. The axis is `bitVector`'s (holeTilt.ts, the ONE core), normalised. The
 * section: `e0` the FLAG-RELATIVE along direction (`+along` from `alongFrom`'s end) made square to the axis, `e1 = axis × e0`,
 * the long edge `cos θ·e0 + σ·sin θ·e1` with `θ = atan(twist)` and `σ = sign(from)·sign(alongFrom)·sign(acrossFrom)`
 * (`sign('min') = 1`), the short edge `axis × long`.
 *
 * Why that σ (inv 44, mirrorMortise is a flag flip): a reflection R along any one dimension flips exactly one flag, and maps
 * the axis to R·axis and e0 to R·e0 (the flag-relative along flips with the flag when R is along `along`, and is untouched
 * otherwise). A reflection reverses a cross product, so e1 goes to −R·e1. For the long edge to go to R·long, σ must change
 * sign under every one-flag flip: the product of the three flag signs does. The mirror test (`mortises.test.ts`) pins this
 * FLAG-DEPENDENCE; it cannot pin σ's overall sign, since the corners are compared as a set and a section is symmetric under
 * long → −long — `−σ` would be an equally equivariant convention (the planner's world twist fixes which one is stored).
 */

const EPS = HOLE_EPS;
const sgn = (f: CutFrom): 1 | -1 => (f === 'min' ? 1 : -1);
const ix = (d: Dimension) => DIMENSION_ORDER.indexOf(d);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
/** `+ 0` turns a `-0` component into `+0` (a square mortise's vectors and corners are exact, compared with toEqual). */
const unit = (a: V3): V3 => { const l = len(a); return [a[0] / l + 0, a[1] / l + 0, a[2] / l + 0]; };
const at = (p: V3, k: number, v: V3): V3 => [p[0] + k * v[0] + 0, p[1] + k * v[1] + 0, p[2] + k * v[2] + 0];

/** Whether the mortise runs through to the opposite face (schema 38). */
export function isThrough(m: Pick<Mortise, 'through'>): boolean {
  return m.through === true;
}

/** THE reader of a mortise's depth along its axis: the stored `depth` of a blind one; for a through one, the axis length
 *  between the entry face's plane and the opposite face's plane (`b[face] / |axis[face]|`: every generator line is that long,
 *  the planes being parallel). */
export function mortiseDepth(b: Pick<Board, Dimension>, m: Mortise): number {
  if (!isThrough(m)) return m.depth as number;
  return b[m.face] / Math.abs(mortiseAxis(b, m)[ix(m.face)]!);
}

/** The mortise's axis, unit, into the part: `bitVector` normalised (never re-derived). */
export function mortiseAxis(_b: Pick<Board, Dimension>, m: Mortise): V3 {
  return unit(bitVector(m));
}

export interface MortiseFrame {
  /** The axis's crossing with the entry face (station along `along`, inset across), ON the face plane. */
  centre: V3;
  axis: V3;
  /** Unit section edges, square to the axis: `long` (the twisted along direction) and `short = axis × long`. */
  long: V3;
  short: V3;
  /** The mouth (on the face plane) and the bottom (`depth` along the axis from each mouth corner; for a THROUGH mortise the
   *  exit, on the opposite face's plane), corners in the order −long−short, +long−short, +long+short, −long+short. */
  mouth: [V3, V3, V3, V3];
  bottom: [V3, V3, V3, V3];
}

const SIGNS: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/** The mortise's prism, board-local (spec §3.3): each section corner's line parallel to the axis, from its crossing with the
 *  face plane to `depth` further along it, so the bottom is parallel to the face. */
export function mortiseFrame(b: Pick<Board, Dimension>, m: Mortise): MortiseFrame {
  const f = ix(m.face);
  const across = acrossOf(m);
  const centre: V3 = [0, 0, 0];
  centre[f] = m.from === 'min' ? 0 : b[m.face];
  centre[ix(m.along)] = m.alongFrom === 'min' ? m.station : b[m.along] - m.station;
  centre[ix(across)] = m.acrossFrom === 'min' ? m.inset : b[across] - m.inset;
  const axis = mortiseAxis(b, m);
  const ea: V3 = [0, 0, 0];
  ea[ix(m.along)] = sgn(m.alongFrom);
  const e0 = unit(at(ea, -dot(ea, axis), axis));
  const e1 = cross(axis, e0);
  const th = Math.atan(m.twist ?? 0);
  const sigma = sgn(m.from) * sgn(m.alongFrom) * sgn(m.acrossFrom);
  const long = at(at([0, 0, 0], Math.cos(th), e0), sigma * Math.sin(th), e1);
  const short = cross(axis, long).map((x) => x + 0) as V3;
  const mouth = SIGNS.map(([sl, ss]) => {
    const q = at(at(centre, (sl * m.long) / 2, long), (ss * m.short) / 2, short);
    // Slid along the axis back onto the face plane; the face coordinate assigned, exactly.
    const p = at(q, (centre[f] - q[f]) / axis[f], axis);
    p[f] = centre[f];
    return p;
  }) as MortiseFrame['mouth'];
  // A through mortise's bottom is its EXIT: each mouth corner slid along the axis onto the opposite face's plane, the face
  // coordinate assigned exactly (the entry's rule); a blind one's is `depth` along the axis.
  const exitAt = m.from === 'min' ? b[m.face] : 0;
  const bottom = mouth.map((p) => {
    if (!isThrough(m)) return at(p, mortiseDepth(b, m), axis);
    const e = at(p, (exitAt - p[f]!) / axis[f]!, axis);
    e[f] = exitAt;
    return e;
  }) as MortiseFrame['bottom'];
  return { centre, axis, long, short, mouth, bottom };
}

/**
 * The step's reference point (spec §4.3), board-local, or null for a mortise without a step: the main section's centre on the
 * entry face, moved `(long/2 + haunchLong/2)` along the frame's `long` vector (`+` for `haunchSide: 'max'`, `-` for `'min'`) and
 * `haunchDepth/2` along the axis. It is the centroid of the step piece Task 3 builds, and PINS `haunchSide`'s convention: the
 * mirror test compares its world position before and after each `mirrorMortise`.
 */
export function stepCentre(b: Pick<Board, Dimension>, m: Mortise): V3 | null {
  if (m.haunchSide === undefined) return null;
  const fr = mortiseFrame(b, m);
  const k = ((m.long + (m.haunchLong as number)) / 2) * (m.haunchSide === 'max' ? 1 : -1);
  return at(at(fr.centre, k, fr.long), (m.haunchDepth as number) / 2, fr.axis);
}

/** A board-local point strictly inside the mortise's prism: within both half-sizes of the section and strictly between the
 *  mouth's plane and the bottom's. */
export function insideMortise(b: Pick<Board, Dimension>, m: Mortise, p: V3): boolean {
  const fr = mortiseFrame(b, m);
  const f = ix(m.face);
  const q: V3 = [p[0] - fr.centre[0], p[1] - fr.centre[1], p[2] - fr.centre[2]];
  const t = sgn(m.from) * q[f];
  return Math.abs(dot(q, fr.long)) < m.long / 2 - EPS && Math.abs(dot(q, fr.short)) < m.short / 2 - EPS
    && t > EPS && t < mortiseDepth(b, m) * Math.abs(fr.axis[f]) - EPS;
}

/** The prism's 8 corners: the mouth's 4, then the bottom's. */
function prismCorners(fr: MortiseFrame): V3[] {
  return [...fr.mouth, ...fr.bottom];
}

/** The box of a point set, as a Region. */
function boxOf(ps: readonly V3[]): Region {
  const out = {} as Region;
  DIMENSION_ORDER.forEach((d, i) => { out[d] = [Math.min(...ps.map((p) => p[i]!)), Math.max(...ps.map((p) => p[i]!))]; });
  return out;
}

/** The mortise's board-local box (its 8 corners'; the prism is their hull, so the box is exact). The region a reader that
 *  judges features by boxes takes (round tenons' `featuresMeeting`). */
export function mortiseRegion(b: Pick<Board, Dimension>, m: Mortise): Region {
  return boxOf(prismCorners(mortiseFrame(b, m)));
}

/*
 * ---- Faults (apron tenons spec §3.4) ----
 */

export type MortiseFault = 'size' | 'tilt' | 'off-flat' | 'breaks-out' | 'meets';

/** A convex prism as a hull for the separating-axis test: its vertices and its three edge directions. */
interface Hull { verts: V3[]; edges: V3[] }

function mortiseHull(fr: MortiseFrame): Hull {
  const d = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return { verts: prismCorners(fr), edges: [fr.axis, d(fr.mouth[1], fr.mouth[0]), d(fr.mouth[3], fr.mouth[0])] };
}

/**
 * A bore piece's BOUNDING prism along its bit (spec §3.4, conservative): the square of half-width r about the bit's line
 * (orthonormal w1, w2 square to the bit: Gram–Schmidt from the face's in-plane axes, so a square bore's prism is its
 * box), between face-parallel caps — the mouth plane and the far one, at axial `reach` (through: the exit) or `reach +
 * r·sin θ` (blind: the bottom disc's deepest point, holeFaults' `tooDeep`). The bore is the hull of its two end curves, each
 * within r of the bit's line and between those planes, so it lies inside. A countersink is judged as its mouth cylinder
 * (`holeEnvelope`).
 */
function boreHull(h: Hole): Hull {
  const a = ix(h.axis);
  const [u, v] = [0, 1, 2].filter((i) => i !== a) as [number, number];
  const bl = len(h.bit);
  const bh: V3 = [h.bit[0] / bl, h.bit[1] / bl, h.bit[2] / bl];
  const eu: V3 = [0, 0, 0]; eu[u] = 1;
  const w1 = unit(at(eu, -bh[u], bh));
  const ev: V3 = [0, 0, 0]; ev[v] = 1;
  const w2 = unit(at(at(ev, -bh[v], bh), -w1[v], w1));
  const sin = Math.hypot(h.bit[u], h.bit[v]) / bl;
  const far = h.through ? h.reach : h.reach + h.radius * sin;
  const mouth = SIGNS.map(([s1, s2]) => {
    const q = at(at(h.centre, s1 * h.radius, w1), s2 * h.radius, w2);
    const p = at(q, h.dir * (h.centre[a] - q[a]), h.bit);
    p[a] = h.centre[a];
    return p;
  });
  const sub = (x: V3, y: V3): V3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  return { verts: [...mouth, ...mouth.map((p) => at(p, far, h.bit))], edges: [h.bit, sub(mouth[1]!, mouth[0]!), sub(mouth[3]!, mouth[0]!)] };
}

/** Two convex hulls meet (touching is meeting, holeFaults' rule): no separating axis among each hull's face normals (the
 *  cross products of its own edge pairs) and the cross products of one edge from each, with a gap above EPS. A degenerate
 *  axis (parallel edges, a zero-size edge) is skipped, which can only fail to separate: conservative. */
function hullsMeet(A: Hull, B: Hull): boolean {
  const ea = A.edges.filter((e) => len(e) > EPS).map(unit);
  const eb = B.edges.filter((e) => len(e) > EPS).map(unit);
  const axes: V3[] = [];
  const pairs = (es: V3[]) => { for (let i = 0; i < es.length; i += 1) for (let j = i + 1; j < es.length; j += 1) axes.push(cross(es[i]!, es[j]!)); };
  pairs(ea);
  pairs(eb);
  for (const x of ea) for (const y of eb) axes.push(cross(x, y));
  for (const n0 of axes) {
    if (len(n0) < 1e-9) continue;
    const n = unit(n0);
    const pa = A.verts.map((p) => dot(p, n));
    const pb = B.verts.map((p) => dot(p, n));
    if (Math.max(...pa) < Math.min(...pb) - EPS || Math.max(...pb) < Math.min(...pa) - EPS) return false;
  }
  return true;
}

/**
 * A band reaching the mortise (spec §3.4's off-flat, CONSERVATIVE). A band's thickness lives in its TYPE, which the part does
 * not carry, so:
 * - with `bandTypes`: the entry face banded (any thickness, tape included: the mouth would be cut through the edging), a band
 *   whose type is not among them (its strip is unknown), or a band's strip (`bandRegions`) meeting the prism's box
 *   (`boxMeets`): a strip on an adjacent side reached in-plane, or on the far side touched by the bottom (zero skin);
 * - without them: ANY band on the part, as round tenons' `featuresMeeting` errs on a long edge — never an under-report.
 */
function bandsMeet(b: Board, m: Mortise, box: Region, bandTypes: readonly BandType[] | undefined): boolean {
  if (b.bands.length === 0) return false;
  if (bandTypes === undefined) return true;
  return b.bands.some((band) => (band.side.across === m.face && band.side.from === m.from) || !bandTypes.some((t) => t.id === band.type))
    || bandRegions(b, bandTypes).some(({ region }) => region !== null && boxMeets(box, region, m.face));
}

/** Box overlap with the holes' contact rule (holeFaults' `pieceOffFlat`): along the face axis CLOSED (a floor on the
 *  bottom leaves zero skin), in the face's plane OPEN (tangency allowed). */
function boxMeets(box: Region, r: Region, face: Dimension): boolean {
  return DIMENSION_ORDER.every((d) => {
    const o = Math.min(box[d][1], r[d][1]) - Math.max(box[d][0], r[d][0]);
    return d === face ? o >= -EPS : o > EPS;
  });
}

const finite = (m: Mortise) => [m.station, m.inset, m.long, m.short, ...(isThrough(m) ? [] : [m.depth ?? NaN]), m.tiltAlong ?? 0, m.tiltAcross ?? 0, m.twist ?? 0].every(Number.isFinite);

/**
 * THE mortise fault decider (spec §3.4), CONSERVATIVE (may over-report, never under-report), never sampled; faults in the
 * order `size`, `tilt`, `off-flat`, `breaks-out`, `meets`. `m` is judged on `b` (stored there or not; the OTHER mortises
 * are `b`'s with a different id).
 * - `size`: `long`, `short` or `depth` not positive (or not finite).
 * - `tilt`: past 45° (`withinTiltBound`, holeTilt's ONE bound).
 * - `off-flat`: a mouth corner past the face's edges (tangent allowed; the mouth is the corners' hull, so exact); a mouth
 *   corner on an angle cut's removed side (`stockChecks`' planes; linear, so the corners are the extremes: exact); the
 *   prism's box meeting a rectangular cut (`stockChecks`' regions), a dovetail zone, a finger-joint zone or a round tenon's
 *   zone (`boxMeets`: closed on the face axis, open in-plane, holes' rule), or a curve or profile (`featureMeetsBox`), or a
 *   band (`bandsMeet`: with `bandTypes`, each band's strip; without them, any band at all). The feature boxes are the WHOLE prism's, not the mouth's: a mouth's box has no extent on the face axis,
 *   which the open through-span test of `featureMeetsBox` never meets, and a feature reached below the face (a dado's floor
 *   at the bottom) must not go unreported — holes judge their whole span the same way.
 * - `breaks-out`: a prism corner outside the stock box (in-plane tangent allowed; on the face axis the bottom reaching the
 *   far face is zero skin, holes' `tooDeep`) or on an angle cut's removed side. Exact: the prism is its corners' hull.
 * - `meets`: the prism meets another mortise's prism or any hole's bore, judged as its bounding prism along its bit
 *   (`boreHull`), by the separating-axis test (`hullsMeet`), touching included.
 * - Through (schema 38): the `breaks-out` depth rule exempts exactly the opposite face's plane (the exit); `off-flat` judges the EXIT
 *   mouth as it judges the entry; every other limit stands.
 * Non-finite numbers stop after `size` and `tilt`: there is no prism to judge.
 */
export function mortiseFaults(b: Board, m: Mortise, bandTypes?: readonly BandType[]): MortiseFault[] {
  const out: MortiseFault[] = [];
  const positive = (x: number) => Number.isFinite(x) && x > 0;
  // A non-finite placement (station, inset, twist or a slope) has no prism to judge: `size`, never a silent `[]` (a NaN slope
  // also fails the tilt bound).
  if (!positive(m.long) || !positive(m.short) || !(isThrough(m) ? m.depth === undefined : positive(m.depth as number)) || !finite(m)) out.push('size');
  if (!withinTiltBound(m.tiltAlong ?? 0, m.tiltAcross ?? 0)) out.push('tilt');
  if (!finite(m)) return out;

  const fr = mortiseFrame(b, m);
  const f = ix(m.face);
  const inPlane = [0, 1, 2].filter((i) => i !== f);
  const corners = prismCorners(fr);
  const box = boxOf(corners);
  const checks = stockChecks(b);
  const below = (p: V3, q: { n: V3; d: number }) => dot(q.n, p) + q.d < -EPS;
  const outside = (p: V3, i: number) => p[i]! < -EPS || p[i]! > b[DIMENSION_ORDER[i]!] + EPS;

  const { view, features } = shapedFeatures(b);
  // A through mortise's EXIT mouth is judged as the entry is (within the opposite face's edges, on kept wood).
  const mouths = isThrough(m) ? [...fr.mouth, ...fr.bottom] : fr.mouth;
  const offFlat = mouths.some((p) => inPlane.some((i) => outside(p, i)))
    || checks.planes.some((q) => mouths.some((p) => below(p, q)))
    || [...checks.regions, ...dovetailZones(b), ...fingerJointZones(b).map((z) => z.region), ...tenonsOf(b).map((t) => tenonZone(b, t))]
      .some((r) => boxMeets(box, r, m.face))
    || features.some((x) => featureMeetsBox(view, x, box))
    || bandsMeet(b, m, box, bandTypes);
  if (offFlat) out.push('off-flat');

  // A through mortise's exit corners ARE on the opposite face's plane (the exit, not a break-out); every other limit stands.
  const deep = (p: V3) => !isThrough(m) && (m.from === 'min' ? p[f]! >= b[m.face] - EPS : p[f]! <= EPS);
  const breaks = corners.some((p) => inPlane.some((i) => outside(p, i)) || deep(p))
    || checks.planes.some((q) => corners.some((p) => below(p, q)));
  if (breaks) out.push('breaks-out');

  const mine = mortiseHull(fr);
  const others = [
    ...mortisesOf(b).filter((o) => o.id !== m.id && finite(o)).map((o) => mortiseHull(mortiseFrame(b, o))),
    ...boardHoles(b).flatMap((h) => holeEnvelope(h).map(boreHull)),
  ];
  if (others.some((o) => hullsMeet(mine, o))) out.push('meets');
  return out;
}

/** The fault kinds of `after`'s mortise `id` that `before`'s did not have (the edit rule, inv 67: an edit is refused only for
 *  what it ADDS; kind-level, so a kept `meets` stays editable). A mortise absent from `after` has none; absent from `before`,
 *  all of its faults are added. */
export function addedMortiseFaults(before: Board, after: Board, id: string, bandTypes?: readonly BandType[]): MortiseFault[] {
  const now = mortisesOf(after).find((m) => m.id === id);
  if (!now) return [];
  const old = mortisesOf(before).find((m) => m.id === id);
  const had = old ? mortiseFaults(before, old, bandTypes) : [];
  return mortiseFaults(after, now, bandTypes).filter((f) => !had.includes(f));
}

/** Whether bore `h` (one hole of a row on `b`, `holeInstances`) meets any of `b`'s mortises (apron tenons spec §6): THE same
 *  conservative test `mortiseFaults`' `meets` uses (the bore's bounding prism along its bit, `boreHull`, against the mortise's
 *  prism, by `hullsMeet`, touching included), read by `holeFaults`, the ONE strict hole decider (inv 50). A mortise with a
 *  non-finite placement has no prism and meets nothing. */
export function boreMeetsMortise(b: Board, h: Hole): boolean {
  const ms = mortisesOf(b).filter(finite);
  if (ms.length === 0) return false;
  const bores = holeEnvelope(h).map(boreHull);
  return ms.some((m) => { const mh = mortiseHull(mortiseFrame(b, m)); return bores.some((x) => hullsMeet(mh, x)); });
}

/** The mortises that are DRAWN: all of them (spec §3.4: a faulted mortise is still drawn, a hole's rule). Whether one seats
 *  a tenon is the joint's question (`mortiseJoints.ts` `seatedInMortise`: no fault at all, judged with the document's band
 *  types), not this list's. */
export function builtMortises(b: Pick<Board, 'mortises'>): readonly Mortise[] {
  return mortisesOf(b);
}

/*
 * ---- The hole-like readers' shape (apron tenons spec §5.2) ----
 */

/** A drawn mortise, board-local: `mortiseFrame`'s mouth and bottom corners (the SAME arrays), in its order (−long−short,
 *  +long−short, +long+short, −long+short). What `partGeometry` carries beside the holes; every hole-like reader (the mesh,
 *  the caps, the drawings, the snaps, the probes) reads it, never the frame again, so face and wall share every vertex. */
export interface MortiseShape {
  id: string;
  mouth: [V3, V3, V3, V3];
  /** The bottom's corners; for a THROUGH mortise the EXIT mouth, on the opposite face's plane. */
  bottom: [V3, V3, V3, V3];
  through: boolean;
}

/** Every drawn mortise's shape, in stored order (`builtMortises`: a faulted one is still drawn). One whose prism has no
 *  finite, positive size (a `size` fault: nothing to draw) is left out. */
export function mortiseShapes(b: Board): MortiseShape[] {
  const out: MortiseShape[] = [];
  for (const m of builtMortises(b)) {
    if (!(m.long > 0 && m.short > 0 && (isThrough(m) || (m.depth as number) > 0)) || !finite(m)) continue;
    const { mouth, bottom } = mortiseFrame(b, m);
    if (![...mouth, ...bottom].every((p) => p.every(Number.isFinite))) continue;
    out.push({ id: m.id, mouth, bottom, through: isThrough(m) });
  }
  return out;
}

const prisms = new WeakMap<MortiseShape, Plane[]>();

/**
 * The mortise's prism as half-spaces whose kept sides are its inside, in `holePrism`'s form (holes.ts): the four side planes
 * (side i through mouth corners i and i+1 and parallel to the axis, exact), then the mouth's cap, then the bottom's — each
 * cap pushed OUT by PRISM_EPS, so a face lying on the mouth's plane is inside it and `minusPrism` opens it. Memoised per shape.
 */
export function mortisePrism(s: MortiseShape): Plane[] {
  const hit = prisms.get(s);
  if (hit) return hit;
  const c: V3 = [0, 0, 0];
  for (const p of [...s.mouth, ...s.bottom]) for (let i = 0; i < 3; i += 1) c[i] += p[i]! / 8;
  const axis = unit([s.bottom[0][0] - s.mouth[0][0], s.bottom[0][1] - s.mouth[0][1], s.bottom[0][2] - s.mouth[0][2]]);
  const inward = (n: V3, p: V3, push: number): Plane => {
    const u = unit(n);
    const k = dot(u, c) - dot(u, p) < 0 ? -1 : 1;
    const nn: V3 = [k * u[0], k * u[1], k * u[2]];
    return { n: nn, d: -dot(nn, p) + push };
  };
  const out: Plane[] = [];
  for (let i = 0; i < 4; i += 1) {
    const a = s.mouth[i]!, b = s.mouth[(i + 1) % 4]!;
    out.push(inward(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], axis), a, 0));
  }
  // The caps: the mouth's and the bottom's planes are parallel (the bottom is parallel to the face).
  const fn = cross([s.mouth[1][0] - s.mouth[0][0], s.mouth[1][1] - s.mouth[0][1], s.mouth[1][2] - s.mouth[0][2]],
    [s.mouth[3][0] - s.mouth[0][0], s.mouth[3][1] - s.mouth[0][1], s.mouth[3][2] - s.mouth[0][2]]);
  out.push(inward(fn, s.mouth[0], PRISM_EPS));
  out.push(inward(fn, s.bottom[0], PRISM_EPS));
  prisms.set(s, out);
  return out;
}

/**
 * Whether a convex face polygon meets the mortise's prism: holes' `holeTouches` rule — a box reject (a mortise prism carries
 * no `prismInfo` box for `touchesPrism`), then the prism's own planes as separators — plus the polygon's OWN plane as a
 * separator. Without the box reject and the own-plane test, a twisted mortise's prism is judged to touch a neighbouring face no prism plane
 * separates it from, which splits that face for nothing (T-junctions: the stool leg's watertight case, measured; either
 * extra separator alone clears it). All are sound: each can only fail to separate. Touching (within HOLE_EPS) is meeting.
 */
export function mortiseTouches(s: MortiseShape, poly: V3[]): boolean {
  const corners = [...s.mouth, ...s.bottom];
  for (let i = 0; i < 3; i += 1) {
    let lo = Infinity, hi = -Infinity, plo = Infinity, phi = -Infinity;
    for (const p of corners) { if (p[i]! < lo) lo = p[i]!; if (p[i]! > hi) hi = p[i]!; }
    for (const p of poly) { if (p[i]! < plo) plo = p[i]!; if (p[i]! > phi) phi = p[i]!; }
    if (plo > hi + EPS || phi < lo - EPS) return false;
  }
  if (poly.length >= 3) {
    const n = cross([poly[1]![0] - poly[0]![0], poly[1]![1] - poly[0]![1], poly[1]![2] - poly[0]![2]],
      [poly[2]![0] - poly[0]![0], poly[2]![1] - poly[0]![1], poly[2]![2] - poly[0]![2]]);
    const l = len(n);
    if (l > 0) {
      const u: V3 = [n[0] / l, n[1] / l, n[2] / l];
      const g = corners.map((p) => dot(u, [p[0] - poly[0]![0], p[1] - poly[0]![1], p[2] - poly[0]![2]]));
      if (g.every((x) => x > EPS) || g.every((x) => x < -EPS)) return false;
    }
  }
  return prismTouches(mortisePrism(s), poly);
}

/** "The mouth is air" (holes' `insideHole` rule, spec §5.2): strictly within the section (the walls are wood) and between
 *  the caps, CLOSED (a point on the mouth's plane over the opening is air). The probes' test (`stockProbe`, line-face hits);
 *  `insideMortise` is the strict interior. */
export function inMortiseAir(s: MortiseShape, p: readonly number[]): boolean {
  const q = mortisePrism(s);
  const at = (i: number) => q[i]!.n[0] * p[0]! + q[i]!.n[1] * p[1]! + q[i]!.n[2] * p[2]! + q[i]!.d;
  return at(0) > EPS && at(1) > EPS && at(2) > EPS && at(3) > EPS && at(4) >= -EPS && at(5) >= -EPS;
}

/** Whether the mortise lies wholly in the stock: no `off-flat` and no `breaks-out` (holes' `holeInStock` rule). A clean one's
 *  walls and bottom are inside the hole-free bodies, so they are drawn whole and are always hidden on paper. `bandTypes`:
 *  the document's (without them any band reads as off-flat, `bandsMeet`'s conservative rule). */
export function mortiseInStock(b: Board, id: string, bandTypes?: readonly BandType[]): boolean {
  const m = mortisesOf(b).find((x) => x.id === id);
  if (!m) return false;
  const f = mortiseFaults(b, m, bandTypes);
  return !f.includes('off-flat') && !f.includes('breaks-out');
}

/** The prism's board-local box, from its shape (`mortiseRegion`'s, without the frame). */
export function shapeRegion(s: MortiseShape): Region {
  return boxOf([...s.mouth, ...s.bottom]);
}

/**
 * A mortise's lines, board-local (apron tenons spec §5.2; inv 16: a line sits on a feature that is drawn): its MOUTH outline,
 * its four WALL edges and its BOTTOM outline. A clean mortise's are its corners' own (the shape's arrays). A faulted one's are
 * each clipped to the stock — the box and every angle cut's kept side (`stockChecks`' planes) — so a mouth run off the flat
 * across an end cut, or a bottom through a face, draws no line in air; a segment wholly outside draws nothing. Rectangular
 * cuts and curves are not clipped against (their waste is judged by `off-flat` and noted, as holes' walls are).
 */
export function mortiseLines(b: Board, s: MortiseShape, clean: boolean): { mouth: [V3, V3][]; walls: [V3, V3][]; bottom: [V3, V3][]; exit: [V3, V3][] } {
  const loop = (q: readonly V3[]) => q.map((p, i) => [p, q[(i + 1) % q.length]!] as [V3, V3]);
  // A through mortise has an EXIT outline instead of a bottom (the bottom list is then empty).
  const raw = {
    mouth: loop(s.mouth), walls: s.mouth.map((p, i) => [p, s.bottom[i]!] as [V3, V3]),
    bottom: s.through ? [] : loop(s.bottom), exit: s.through ? loop(s.bottom) : [],
  };
  if (clean) return raw;
  const planes = stockPlanes(b);
  const clip = (segs: [V3, V3][]) => segs.flatMap(([A, E]) => { const c = clipSegment(planes, A, E); return c ? [c] : []; });
  return { mouth: clip(raw.mouth), walls: clip(raw.walls), bottom: clip(raw.bottom), exit: clip(raw.exit) };
}

/** Whether a board-local point is on the stock (closed): inside the box and on every angle cut's kept side. */
export function onStock(b: Board, p: readonly number[]): boolean {
  return stockPlanes(b).every((q) => dot(q.n, p as V3) + q.d >= -EPS);
}

/** The stock's convex: the box's six faces, then every angle cut's kept half-space (`n·x + d ≥ 0` inside). */
function stockPlanes(b: Board): Plane[] {
  const box: Plane[] = [];
  DIMENSION_ORDER.forEach((d, i) => {
    const n0: V3 = [0, 0, 0]; n0[i] = 1;
    const n1: V3 = [0, 0, 0]; n1[i] = -1;
    box.push({ n: n0, d: 0 }, { n: n1, d: b[d] });
  });
  return [...box, ...stockChecks(b).planes.map((q) => ({ n: q.n, d: q.d }))];
}

/** A segment clipped to the half-spaces' intersection (closed, EPS), or null when nothing of it is left. */
function clipSegment(planes: readonly Plane[], A: V3, E: V3): [V3, V3] | null {
  let t0 = 0, t1 = 1;
  for (const q of planes) {
    const ga = dot(q.n, A) + q.d, ge = dot(q.n, E) + q.d;
    if (ga < -EPS && ge < -EPS) return null;
    if (ga < -EPS) t0 = Math.max(t0, ga / (ga - ge));
    else if (ge < -EPS) t1 = Math.min(t1, ga / (ga - ge));
  }
  if (t1 - t0 <= EPS) return null;
  const at = (t: number): V3 => (t === 0 ? A : t === 1 ? E : [A[0] + t * (E[0] - A[0]), A[1] + t * (E[1] - A[1]), A[2] + t * (E[2] - A[2])]);
  return [at(t0), at(t1)];
}
