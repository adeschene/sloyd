import type { BandType, Board, CutFrom, Dimension, Mortise, Region } from './types';
import type { V3 } from './angleCuts';
import type { Units } from '../units/length';
import { DIMENSION_ORDER } from './geometry';
import { reachedRegion } from './cuts';
import { geometryBoard } from './profiles';
import { acrossOf, bitVector, withinTiltBound } from './holeTilt';
import { holeEnvelope, HOLE_EPS, HOLE_SEGMENTS, mm, PRISM_EPS, prismTouches, type Hole, type Plane } from './holes';
import { at, boreHull, clipSegment, cross, dot, hullOf, hullsMeet, len, prismPlanes, SIGNS, stadiumRings, unit, type Hull, type Quad } from './hulls';
import { honouredHoles, stockChecks } from './holeFaults';
import { bandRegions, featureFloorMeetsBox, shapedFeatures } from './featureRegions';
import { dovetailZones } from './dovetails';
import { fingerJointZones } from './boxJoints';
import { endCutOf, tenonsOf, tenonZone } from './roundTenons';

/**
 * Every field of `Mortise` that decides "same mortise": all but `id` (apron tenons spec §3.3). A TABLE CHECKED AGAINST THE
 * TYPE (invariant 40's pattern): a new `Mortise` field fails `tsc` here until it is listed.
 */
export const MORTISE_FIELDS = {
  face: true, from: true, along: true, alongFrom: true, station: true, acrossFrom: true, inset: true,
  long: true, short: true, depth: true, through: true, haunchSide: true, haunchLong: true, haunchDepth: true, tiltAlong: true, tiltAcross: true, twist: true, domino: true, ends: true, material: true, flare: true, pinDiameter: true, pinAt: true, pinFrom: true, pinOffset: true, pinDepth: true, pinSpacing: true, pinStagger: true, pegMaterial: true,
} as const satisfies Record<Exclude<keyof Mortise, 'id'>, true>;

const KEYS = Object.keys(MORTISE_FIELDS) as (keyof typeof MORTISE_FIELDS)[];
/** Schema 37's positional form; `through`, the haunch group and `domino` (schema 45) are appended BY NAME only when present (inv 40, the head precedent). */
const OPTIONAL_KEYS = ['through', 'haunchSide', 'haunchLong', 'haunchDepth', 'domino', 'ends', 'material', 'flare', 'pinDiameter', 'pinAt', 'pinFrom', 'pinOffset', 'pinDepth', 'pinSpacing', 'pinStagger', 'pegMaterial'] as const;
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

/** Whether a mortise is ROUND-ENDED (round-ended mortises spec §3, fu 898; inv 67): the ONE predicate. A stored `ends: 'round'`
 *  (shop-made) or ANY Domino (C2: a Domino joiner cuts half-circle ends), and never a tilted or twisted mortise (C10). Everything
 *  drawn or cut away reads its stadium; every fault, pair and overlap test judges its rectangle. */
export function roundEnded(m: Pick<Mortise, 'ends' | 'domino' | 'tiltAlong' | 'tiltAcross' | 'twist'>): boolean {
  if ((m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0 || (m.twist ?? 0) !== 0) return false;
  return m.ends === 'round' || m.domino !== undefined;
}

/** Whether the mortise is stepped (schema 38; the group is all-or-none, so one key tells). */
export function hasStep(m: Pick<Mortise, 'haunchSide'>): boolean {
  return m.haunchSide !== undefined;
}

/** Whether the mortise is FLARED (flared mortises spec M1): longer at its far end than at its mouth. */
export function isFlared(m: Pick<Mortise, 'flare'>): boolean {
  return m.flare !== undefined;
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

/** A mortise centre's across place (fu 902): its distance from the min side of its across dimension (the one neither its entry
 *  face nor its `along`), `inset` from `'min'`, the part's extent less `inset` from `'max'`. Read by the doubled rows' readers
 *  (Loose tenon again's kept rows, the Plans key). */
export function mortiseAcrossPlace(b: Pick<Board, Dimension>, m: Mortise): number {
  const dim = DIMENSION_ORDER.find((d) => d !== m.face && d !== m.along)!;
  return m.acrossFrom === 'max' ? b[dim] - m.inset : m.inset;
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
 *  below), so the step stays at the same end; `stepCentre`'s mirror test pins it. A drawbore pin's `pinFrom` (fu 711) is a side of the
 *  across dimension, so it flips exactly when `acrossFrom` does (spec D8). Its own inverse. */
export function mirrorMortise(m: Mortise, d: Dimension): Mortise {
  if (d === m.face) return { ...m, from: flip(m.from) };
  if (d === m.along) return { ...m, alongFrom: flip(m.alongFrom) };
  return { ...m, acrossFrom: flip(m.acrossFrom), ...(m.pinFrom !== undefined ? { pinFrom: flip(m.pinFrom) } : {}) };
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

/** The mortise's depth past the tenon's tip (a glue pocket; the tip never bottoms out): 1/16", 2 mm. Its home is here (moved from
 *  `aprons.ts`, fu 674) so a reader of mortises (`looseTenons.ts`) takes it without the planners' import graph. */
const MORTISE_CLEARANCE = { imperial: 1 / 16, metric: mm(2) } as const;
/** THE clearance of a blind mortise past its tenon's tip, per the units. */
export const mortiseClearance = (u: Units) => (u.display === 'metric-mm' ? MORTISE_CLEARANCE.metric : MORTISE_CLEARANCE.imperial);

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
   *  exit, on the opposite face's plane), corners in the order −long−short, +long−short, +long+short, −long+short. A FLARED one's
   *  lie `flare` further out along ±long (flared mortises spec M4): the one place that knows it. */
  mouth: [V3, V3, V3, V3];
  bottom: [V3, V3, V3, V3];
}

/** The frame's unit vectors, which read no size of the part: the axis, `long` (the twisted along direction) and `short`. */
function frameVectors(m: Mortise): { axis: V3; long: V3; short: V3 } {
  const axis = unit(bitVector(m));
  const ea: V3 = [0, 0, 0];
  ea[ix(m.along)] = sgn(m.alongFrom);
  const e0 = unit(at(ea, -dot(ea, axis), axis));
  const e1 = cross(axis, e0);
  const th = Math.atan(m.twist ?? 0);
  const sigma = sgn(m.from) * sgn(m.alongFrom) * sgn(m.acrossFrom);
  const long = at(at([0, 0, 0], Math.cos(th), e0), sigma * Math.sin(th), e1);
  const short = cross(axis, long).map((x) => x + 0) as V3;
  return { axis, long, short };
}

/** A section point slid along the axis back onto the entry face's plane, the face coordinate assigned exactly. */
function ontoFace(q: V3, centre: V3, axis: V3, f: number): V3 {
  const p = at(q, (centre[f] - q[f]) / axis[f], axis);
  p[f] = centre[f];
  return p;
}

/** The mortise's prism, board-local (spec §3.3): each section corner's line parallel to the axis, from its crossing with the
 *  face plane to `depth` further along it, so the bottom is parallel to the face. */
export function mortiseFrame(b: Pick<Board, Dimension>, m: Mortise): MortiseFrame {
  const f = ix(m.face);
  const across = acrossOf(m);
  const centre: V3 = [0, 0, 0];
  centre[f] = m.from === 'min' ? 0 : b[m.face];
  centre[ix(m.along)] = m.alongFrom === 'min' ? m.station : b[m.along] - m.station;
  centre[ix(across)] = m.acrossFrom === 'min' ? m.inset : b[across] - m.inset;
  const { axis, long, short } = frameVectors(m);
  // Each corner slid along the axis back onto the face plane; the face coordinate assigned, exactly.
  const mouth = SIGNS.map(([sl, ss]) => ontoFace(at(at(centre, (sl * m.long) / 2, long), (ss * m.short) / 2, short), centre, axis, f)) as MortiseFrame['mouth'];
  // A through mortise's bottom is its EXIT: each mouth corner slid along the axis onto the opposite face's plane, the face
  // coordinate assigned exactly (the entry's rule); a blind one's is `depth` along the axis.
  const exitAt = m.from === 'min' ? b[m.face] : 0;
  // Flared (M4): the widened corners slid onto the ENTRY face first (with a tilt `long` does not lie in it), so the bottom is parallel to it.
  const spread = m.flare === undefined ? mouth
    : SIGNS.map(([sl, ss]) => ontoFace(at(at(centre, sl * (m.long / 2 + m.flare!), long), (ss * m.short) / 2, short), centre, axis, f));
  const bottom = spread.map((p) => {
    if (!isThrough(m)) return at(p, mortiseDepth(b, m), axis);
    const e = at(p, (exitAt - p[f]!) / axis[f]!, axis);
    e[f] = exitAt;
    return e;
  }) as MortiseFrame['bottom'];
  return { centre, axis, long, short, mouth, bottom };
}

/*
 * ---- The step (haunched tenons, spec §4.3) ----
 */

/**
 * The step piece of a stepped mortise, board-local, in the main's corner order (−long−short, +long−short, +long+short,
 * −long+short): the main section's short edge carried `haunchLong` past its long end on `haunchSide` (`max`: along +`long`,
 * the frame's flag-relative long; a mirror never flips the flag, Task 1), its mouth slid along the axis onto the entry face's
 * plane (the face coordinate assigned exactly, as the main mouth's), its bottom `haunchDepth` along the axis from each mouth
 * corner (parallel to the face). Its two INNER mouth corners ARE the main mouth's corner objects on that end, so the two pieces
 * share their face exactly over `[0, haunchDepth]`. Always blind, in a through mortise too.
 */
function stepPiece(fr: MortiseFrame, m: Mortise): { mouth: Quad; bottom: Quad } {
  const f = ix(m.face);
  const k = m.haunchSide === 'max' ? 1 : -1;
  const reach = m.long / 2 + (m.haunchLong as number);
  const outer = (ss: number) => ontoFace(at(at(fr.centre, k * reach, fr.long), (ss * m.short) / 2, fr.short), fr.centre, fr.axis, f);
  const mouth: Quad = k > 0 ? [fr.mouth[1], outer(-1), outer(1), fr.mouth[2]] : [outer(-1), fr.mouth[0], fr.mouth[3], outer(1)];
  const bottom = mouth.map((p) => at(p, m.haunchDepth as number, fr.axis)) as Quad;
  return { mouth, bottom };
}

/** THE test that a mortise's step piece exists (review fix 2: one predicate for every reader — the faults, the box, the hulls,
 *  the air, the shape): the group present, finite and positive, and `haunchDepth` short of the mortise's depth
 *  (`mortiseDepth`). A step failing it is a kept `size` fault and is nowhere else: not judged, not in the box or the hulls, not
 *  air, not drawn. */
export const stepUsable = (b: Pick<Board, Dimension>, m: Mortise) => hasStep(m)
  && [m.haunchLong, m.haunchDepth].every((x) => Number.isFinite(x) && (x as number) > 0)
  && (m.haunchDepth as number) < mortiseDepth(b, m) - EPS;

/**
 * The step's reference point (spec §4.3), board-local, or null for a mortise without a step: the CENTROID of the step piece's
 * 8 corners (`stepPiece`, controller ruling R1 refined). It PINS `haunchSide`'s convention: the mirror test compares its world
 * position before and after each `mirrorMortise`, and the built piece's centroid equals it (a test).
 */
export function stepCentre(b: Pick<Board, Dimension>, m: Mortise): V3 | null {
  if (m.haunchSide === undefined) return null;
  const { mouth, bottom } = stepPiece(mortiseFrame(b, m), m);
  const ps = [...mouth, ...bottom];
  return [0, 1, 2].map((i) => ps.reduce((s, p) => s + p[i]!, 0) / 8) as V3;
}

/**
 * The stock side the step points toward (spec §7.1): the dimension its long step (`±long`, by `haunchSide`) points NEAREST
 * to, and that dimension's side; null without a step. `long` reads no size of the part, so the text (`mortiseText`) and the
 * fault exemption read the same answer.
 */
export function stepToward(m: Mortise): { dim: Dimension; side: CutFrom } | null {
  if (!hasStep(m)) return null;
  const { long } = frameVectors(m);
  const k = m.haunchSide === 'max' ? 1 : -1;
  let i = 0;
  for (let j = 1; j < 3; j += 1) if (Math.abs(long[j]!) > Math.abs(long[i]!)) i = j;
  return { dim: DIMENSION_ORDER[i]!, side: k * long[i]! > 0 ? 'max' : 'min' };
}

/** The board-local unit vector the step points along (the frame's `long` edge toward `haunchSide`), or null without a step
 *  (copy review fu 756 B: the words read its world direction through `axisFrame`). Index order is `DIMENSION_ORDER`. */
export function stepDirection(m: Mortise): V3 | null {
  if (!hasStep(m)) return null;
  const k = m.haunchSide === 'max' ? 1 : -1;
  return frameVectors(m).long.map((x) => k * x + 0) as V3;
}

/** Whether a mortise's `size` fault is the STEP's alone (copy review fu 756 E): a step is present and not `stepUsable` while
 *  the main section, its depth and its numbers are fine. Reads the same predicates `mortiseFaults` does; decides nothing. */
export function sizeFaultIsStep(b: Pick<Board, Dimension>, m: Mortise): boolean {
  if (!hasStep(m) || stepUsable(b, m)) return false;
  const positive = (x: number) => Number.isFinite(x) && x > 0;
  const main = positive(m.long) && positive(m.short) && (isThrough(m) ? m.depth === undefined : positive(m.depth as number))
    && [m.station, m.inset, ...(isThrough(m) ? [] : [m.depth ?? NaN]), m.tiltAlong ?? 0, m.tiltAcross ?? 0, m.twist ?? 0].every(Number.isFinite);
  return main;
}

/**
 * The END the step may leave through (spec §7.1, the ONE break-out exemption): the receiver's end on the `length` dimension
 * the step points nearest to (`stepToward`), when that end is square or carries ONE end miter (`endCutOf`'s rule); null
 * otherwise — the step pointing nearest a width or thickness side, or an end with any other cut (conservative: no exemption).
 * `cut` is the miter's id (its kept half-space in `stockChecks` carries it), absent on a square end.
 */
function stepEnd(b: Board, m: Mortise): { side: CutFrom; cut?: string } | null {
  const t = stepToward(m);
  if (!t || t.dim !== 'length') return null;
  const c = endCutOf(b, t.side);
  if (c === 'other') return null;
  return c ? { side: t.side, cut: c.id } : { side: t.side };
}

/** The end's limits as kept half-spaces (`n·x + d ≥ 0` inside): the box's end plane, then the end miter's plane if any. */
function endPlanes(b: Board, end: { side: CutFrom; cut?: string }): Plane[] {
  const box: Plane = end.side === 'max' ? { n: [-1, 0, 0], d: b.length } : { n: [1, 0, 0], d: 0 };
  const miter = end.cut === undefined ? [] : stockChecks(b).planes.filter((q) => q.cut.id === end.cut).map((q) => ({ n: q.n, d: q.d }));
  return [box, ...miter];
}

/**
 * A step that runs out through its end (`stepEnd`), trimmed onto that end's plane (spec §7.2): its four OUTER corners (mouth
 * then bottom, −short then +short) moved along the step's long edges onto the plane — the end miter's when the end has one,
 * else the box's end plane (its length coordinate then assigned exactly). Null unless the trim is one clean quad: all four
 * outer corners on or past the plane and all four inner corners strictly inside (else the drawing takes the clipped path,
 * holes' faulted rule). A corner within EPS of the plane is taken as it is (flush).
 */
function stepTrim(b: Board, m: Mortise, piece: { mouth: Quad; bottom: Quad }): { mouth: [V3, V3]; bottom: [V3, V3] } | null {
  const end = stepEnd(b, m);
  if (!end) return null;
  const planes = endPlanes(b, end);
  const q = planes[planes.length - 1]!;
  const g = (p: V3) => dot(q.n, p) + q.d;
  const [oi, ii] = m.haunchSide === 'max' ? [[1, 2], [0, 3]] : [[0, 3], [1, 2]];
  const pairs = [...[0, 1].map((k) => [piece.mouth[ii[k]!]!, piece.mouth[oi[k]!]!]), ...[0, 1].map((k) => [piece.bottom[ii[k]!]!, piece.bottom[oi[k]!]!])] as [V3, V3][];
  if (pairs.some(([inner, outer]) => !(g(inner) > EPS) || !(g(outer) <= EPS))) return null;
  const trimmed = pairs.map(([inner, outer]) => {
    const go = g(outer);
    if (go >= -EPS) return outer;
    const gi = g(inner);
    const t = gi / (gi - go);
    const p: V3 = [inner[0] + t * (outer[0] - inner[0]), inner[1] + t * (outer[1] - inner[1]), inner[2] + t * (outer[2] - inner[2])];
    if (end.cut === undefined) p[0] = end.side === 'max' ? b.length : 0;
    return p;
  });
  // A miter's trim stays within the box's end (it removes wood only), checked rather than assumed.
  if (trimmed.some((p) => planes.some((x) => dot(x.n, p) + x.d < -EPS))) return null;
  return { mouth: [trimmed[0]!, trimmed[1]!], bottom: [trimmed[2]!, trimmed[3]!] };
}

/** Whether a shape's usable step leaves the stock through its end (spec §7.2): `!stepInStock`, from the shape — trimmed there
 *  (`haunch.end`) or only partly (a diagonal end plane crossing its outer face). False for a step-free shape. The air whose
 *  stock edges `edgesOf` takes out. */
export function stepLeavesStock(b: Board, s: MortiseShape): boolean {
  if (!s.haunch) return false;
  const m = mortisesOf(b).find((x) => x.id === s.id);
  return m !== undefined && !stepInStock(b, m, s.haunch);
}

/** The step's corners strictly inside the stock at its end (`stepEnd`'s limits, by more than EPS): a step that reaches
 *  its end, flush or past, leaves the stock there (fault-free, but not in the stock). True for a step-free mortise. */
export function stepInStock(b: Board, m: Mortise, piece?: { mouth: Quad; bottom: Quad }): boolean {
  if (!stepUsable(b, m)) return true;
  const end = stepEnd(b, m);
  if (!end) return true;   // no exemption: a corner past any limit is already a fault
  const { mouth, bottom } = piece ?? stepPiece(mortiseFrame(b, m), m);
  const planes = endPlanes(b, end);
  return [...mouth, ...bottom].every((p) => planes.every((q) => dot(q.n, p) + q.d > EPS));
}

/** The step piece's extent along the length (board-local x: `[min, max]` of its 8 corners), or null for a mortise without a
 *  usable step (`stepUsable`). Level the ends reads it: a step clear of a moving end is carried, one near it refuses. */
export function stepLengthRange(b: Board, m: Mortise): [number, number] | null {
  if (!stepUsable(b, m)) return null;
  const { mouth, bottom } = stepPiece(mortiseFrame(b, m), m);
  const xs = [...mouth, ...bottom].map((p) => p[0]);
  return [Math.min(...xs), Math.max(...xs)];
}

/** A board-local point strictly inside the mortise: strictly inside its main prism (within both half-sizes of the section and
 *  strictly between the mouth's plane and the bottom's), or — a stepped one — strictly inside the UPPER prism the two pieces
 *  make together over `[0, haunchDepth]` (the main section carried `haunchLong` further along `long`), so the shared face's
 *  interior there is inside, as it is air. */
export function insideMortise(b: Pick<Board, Dimension>, m: Mortise, p: V3): boolean {
  const fr = mortiseFrame(b, m);
  const f = ix(m.face);
  const q: V3 = [p[0] - fr.centre[0], p[1] - fr.centre[1], p[2] - fr.centre[2]];
  const t = sgn(m.from) * q[f];
  const a = dot(q, fr.long);
  const across = Math.abs(dot(q, fr.short)) < m.short / 2 - EPS;
  const deep = mortiseDepth(b, m) * Math.abs(fr.axis[f]);
  // A flared one is longer the deeper the point lies (M5).
  if (Math.abs(a) < m.long / 2 + (m.flare ?? 0) * (t / deep) - EPS && across && t > EPS && t < deep - EPS) return true;
  if (!stepUsable(b, m)) return false;
  const k = m.haunchSide === 'max' ? 1 : -1;
  const s = k * a;
  return s > -m.long / 2 + EPS && s < m.long / 2 + (m.haunchLong as number) - EPS && across
    && t > EPS && t < (m.haunchDepth as number) * Math.abs(fr.axis[f]) - EPS;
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

/** The mortise's board-local box (its 8 corners', and a stepped one's step piece's 8 too; each piece is its corners' hull, so
 *  the box is exact). The region a reader that judges features by boxes takes (round tenons' `featuresMeeting`). */
export function mortiseRegion(b: Pick<Board, Dimension>, m: Mortise): Region {
  const fr = mortiseFrame(b, m);
  if (!stepUsable(b, m)) return boxOf(prismCorners(fr));
  const st = stepPiece(fr, m);
  return boxOf([...prismCorners(fr), ...st.mouth, ...st.bottom]);
}

/*
 * ---- A mortise in a groove (panel grooves spec, fu 759) ----
 */

interface MortiseGroove { cut: string; region: Region; depth: number }

/**
 * THE recogniser of a mortise cut in the FLOOR of a groove (panel grooves spec G2, inv 67): the one rectangular cut on the mortise's own face and
 * side whose floor holds its WHOLE mouth, and which is shallower than the mortise; null otherwise. A usable step's mouth counts too, but for what of it
 * lies past the end it may leave through (`stepEnd`), and only where the cut runs out there. Never an undercut cut, a tilted or twisted mortise, or a
 * Domino's; two such cuts (one inside another) are no groove. The numbers stay measured from the FACE (G1).
 */
export function mortiseGroove(b: Board, m: Mortise): MortiseGroove | null {
  if (b.cuts.length === 0 || m.domino !== undefined || !finite(m)) return null;
  if ((m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0 || (m.twist ?? 0) !== 0) return null;
  const near = b.cuts.filter((c) => c.face === m.face && c.from === m.from && c.undercut === undefined);
  if (near.length === 0) return null;
  const fr = mortiseFrame(b, m);
  const st = stepUsable(b, m) ? stepPiece(fr, m) : null;
  const end = st ? stepEnd(b, m) : null;
  const view = geometryBoard(b);
  const plane = DIMENSION_ORDER.filter((d) => d !== m.face);
  const within = (p: V3, r: Region, step: boolean) => plane.every((d) => {
    const x = p[ix(d)]!;
    const past = step && end !== null && d === 'length';
    return (x >= r[d][0] - EPS || (past && end.side === 'min' && r[d][0] <= EPS)) && (x <= r[d][1] + EPS || (past && end.side === 'max' && r[d][1] >= b.length - EPS));
  });
  const hits = near.flatMap((c) => {
    const region = reachedRegion(view, c);
    const depth = region[m.face][1] - region[m.face][0];
    if (!(depth > EPS) || !(depth < mortiseDepth(b, m) - EPS)) return [];
    return fr.mouth.every((p) => within(p, region, false)) && (st === null || st.mouth.every((p) => within(p, region, true))) ? [{ cut: c.id, region, depth }] : [];
  });
  return hits.length === 1 ? hits[0]! : null;
}

/** The groove under the point `p` of `b`'s stock face, or null: one plain rectangular cut on that face whose floor lies under it (the shoulder
 *  readers' question, G7, asked before any mortise exists). */
export function grooveUnder(b: Board, face: Dimension, from: CutFrom, p: V3): MortiseGroove | null {
  const view = geometryBoard(b);
  const hits = b.cuts.flatMap((c) => {
    if (c.face !== face || c.from !== from || c.undercut !== undefined) return [];
    const r = reachedRegion(view, c);
    const depth = r[face][1] - r[face][0];
    return depth > EPS && depth < b[face] - EPS && DIMENSION_ORDER.every((d) => d === face || (p[ix(d)]! > r[d][0] + EPS && p[ix(d)]! < r[d][1] - EPS)) ? [{ cut: c.id, region: r, depth }] : [];
  });
  return hits.length === 1 ? hits[0]! : null;
}

/** `mortiseFaults` for the readers that take no grooved mortise (G8, G12: loose tenons, Dominos and aprons): one in a groove reads `off-flat`, as every one
 *  did before fu 759. */
export function flatMortiseFaults(b: Board, m: Mortise, bandTypes?: readonly BandType[]): MortiseFault[] {
  const out = mortiseFaults(b, m, bandTypes);
  return out.includes('off-flat') || mortiseGroove(b, m) === null ? out : ['off-flat', ...out];
}

/** A mouth put on its groove's floor (spec G4): the face coordinate assigned exactly, and a corner on one of the groove's walls (within EPS) put on it,
 *  so the mortise's walls go on from the groove's with no sliver between. */
function ontoFloor(p: V3, m: Mortise, g: MortiseGroove): V3 {
  const q = [...p] as V3;
  for (const d of DIMENSION_ORDER) {
    const i = ix(d);
    if (d === m.face) q[i] = m.from === 'min' ? g.region[d][1] : g.region[d][0];
    else for (const w of g.region[d]) if (Math.abs(q[i]! - w) <= EPS) q[i] = w;
  }
  return q;
}

/*
 * ---- Faults (apron tenons spec §3.4) ----
 */

export type MortiseFault = 'round-shape' | 'flare-shape' | 'size' | 'tilt' | 'off-flat' | 'breaks-out' | 'meets';

function mortiseHull(fr: MortiseFrame, m: Mortise): Hull {
  const h = hullOf(fr.mouth, fr.bottom, fr.axis);
  if (!isFlared(m)) return h;
  // Flared (M5): the two end walls' sloping edges.
  const slant = (i: 0 | 1): V3 => [0, 1, 2].map((k) => fr.bottom[i][k]! - fr.mouth[i][k]!) as V3;
  return { ...h, edges: [...h.edges, slant(0), slant(1)] };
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

const finite = (m: Mortise) => [m.station, m.inset, m.long, m.short, ...(isThrough(m) ? [] : [m.depth ?? NaN]), ...(hasStep(m) ? [m.haunchLong ?? NaN, m.haunchDepth ?? NaN] : []), m.tiltAlong ?? 0, m.tiltAcross ?? 0, m.twist ?? 0, m.flare ?? 0].every(Number.isFinite);

/** A hull of each of the mortise's pieces: the main prism, then a stepped one's step piece (spec §4.3: judged per piece). */
function piecesHulls(b: Pick<Board, Dimension>, m: Mortise, fr: MortiseFrame = mortiseFrame(b, m)): Hull[] {
  const main = mortiseHull(fr, m);
  if (!stepUsable(b, m)) return [main];
  const st = stepPiece(fr, m);
  return [main, hullOf(st.mouth, st.bottom, fr.axis)];
}

/** The corner points of each of the mortise's pieces (`piecesHulls`' pieces: the main prism, then a usable step's step piece), in
 *  `b`'s frame: what the Domino corner stagger (fu 932 M3, `looseTenonPlan.ts` `staggerOf`) boxes as its blockers, so it reads
 *  the same pieces `meets` judges. */
export function mortisePieceCorners(b: Pick<Board, Dimension>, m: Mortise): V3[][] {
  const fr = mortiseFrame(b, m);
  const main = [...fr.mouth, ...fr.bottom];
  if (!stepUsable(b, m)) return [main];
  const st = stepPiece(fr, m);
  return [main, [...st.mouth, ...st.bottom]];
}

/** A hull of every piece of every one of `b`'s mortises with a finite placement (`piecesHulls`, the per-piece hulls
 *  `mortiseFaults`' `meets` and `boreMeetsMortise` judge), for another feature's meets test (splined miters spec §4: a slot
 *  meets any mortise piece). A non-finite mortise has no prism and contributes none. */
export function mortiseHulls(b: Board): Hull[] {
  return mortisesOf(b).filter(finite).flatMap((m) => piecesHulls(b, m));
}

/**
 * THE mortise fault decider (spec §3.4), CONSERVATIVE (may over-report, never under-report), never sampled; faults in the
 * order `size`, `tilt`, `off-flat`, `breaks-out`, `meets`. `m` is judged on `b` (stored there or not; the OTHER mortises
 * are `b`'s with a different id).
 * - `size`: `long`, `short` or `depth` not positive (or not finite).
 * - `tilt`: past 45° (`withinTiltBound`, holeTilt's ONE bound).
 * - `off-flat`: a mouth corner past the face's edges (tangent allowed; the mouth is the corners' hull, so exact); a mouth
 *   corner on an angle cut's removed side (`stockChecks`' planes; linear, so the corners are the extremes: exact); the
 *   prism's box meeting a rectangular cut (`stockChecks`' regions), a dovetail zone, a finger-joint zone or a round tenon's
 *   zone (`boxMeets`: closed on the face axis, open in-plane, holes' rule), or a curve or profile (`featureFloorMeetsBox`, the
 *   same rule: a floor on the waste is zero skin, a wall on its edge passes; fu 1023, it was open on every axis before), or a
 *   band (`bandsMeet`: with `bandTypes`, each band's strip; without them, any band at all). The feature boxes are the WHOLE prism's, not the mouth's: a mouth's box has no extent on the face axis,
 *   and a feature reached below the face (a dado's floor at the bottom) must not go unreported — holes judge their whole span
 *   the same way.
 * - `breaks-out`: a prism corner outside the stock box (in-plane tangent allowed; on the face axis the bottom reaching the
 *   far face is zero skin, holes' `tooDeep`) or on an angle cut's removed side. Exact: the prism is its corners' hull.
 * - `meets`: the prism meets another mortise's prism or any hole's bore, judged as its bounding prism along its bit
 *   (`boreHull`), by the separating-axis test (`hullsMeet`), touching included.
 * - Through (schema 38): the `breaks-out` depth rule exempts exactly the opposite face's plane (the exit); `off-flat` judges the EXIT
 *   mouth as it judges the entry; every other limit stands.
 * - Stepped (schema 38, spec §4.3, §7.1): the step piece (`stepPiece`) is judged as a mortise, PER PIECE — `size` (its numbers
 *   positive, and `haunchDepth` short of the mortise's depth, `mortiseDepth`: a step as deep as its mortise is no step),
 *   `off-flat` (its mouth's two tests and its own box against the features), `breaks-out` (its corners, the depth rule ALWAYS:
 *   the step is blind in a through mortise too) and `meets` (each piece against every piece of every other mortise and every
 *   bore; the two pieces of one mortise never meet each other). **The ONE exemption** (`stepEnd`): the STEP piece may leave
 *   through the receiver's END on the length dimension it points nearest to — the box's end plane, and that end's ONE end miter
 *   (`endCutOf`'s rule) — in `breaks-out` and in `off-flat`'s two mouth tests, an overshoot past it included; a step corner
 *   past it is still judged against every other limit. The MAIN piece gets no exemption.
 * Non-finite numbers stop after `size` and `tilt`: there is no prism to judge.
 */
export function mortiseFaults(b: Board, m: Mortise, bandTypes?: readonly BandType[]): MortiseFault[] {
  const out: MortiseFault[] = [];
  // Round ends (round-edged cut tenons spec §5, fu 926): never on a stepped, tilted or twisted mortise (the loader would drop it,
  // schema 48's gate), decided FIRST so its words win; a mortise without `ends` is judged byte for byte as before.
  if (m.ends === 'round' && (hasStep(m) || (m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0 || (m.twist ?? 0) !== 0)) out.push('round-shape');
  // A flare (flared mortises spec M2) never on a stepped, round-ended or Domino mortise (the loader's rule).
  if (isFlared(m) && (hasStep(m) || m.ends === 'round' || m.domino !== undefined)) out.push('flare-shape');
  const positive = (x: number) => Number.isFinite(x) && x > 0;
  // A non-finite placement (station, inset, twist or a slope) has no prism to judge: `size`, never a silent `[]` (a NaN slope
  // also fails the tilt bound).
  const stepSize = !hasStep(m) || stepUsable(b, m);
  if (!positive(m.long) || !positive(m.short) || !(isThrough(m) ? m.depth === undefined : positive(m.depth as number)) || !finite(m) || !stepSize || (isFlared(m) && !positive(m.flare!))) out.push('size');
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
  const st = stepUsable(b, m) ? stepPiece(fr, m) : null;
  // The step's ONE exemption (spec §7.1): its end's box plane (length, on that side) and that end's one miter.
  const end = st ? stepEnd(b, m) : null;
  const pastEnd = (p: V3, i: number) => end !== null && i === 0 && (end.side === 'max' ? p[0]! > b.length + EPS : p[0]! < -EPS);
  const stepOutside = (p: V3, i: number) => outside(p, i) && !pastEnd(p, i);
  const stepPlanes = end?.cut === undefined ? checks.planes : checks.planes.filter((q) => q.cut.id !== end.cut);

  const { view, features } = shapedFeatures(b);
  // The groove whose floor the mouth lies on (fu 759): that ONE cut, once, and nothing else is left out.
  const groove = mortiseGroove(b, m);
  const own = groove ? checks.regions.findIndex((r) => DIMENSION_ORDER.every((d) => r[d][0] === groove.region[d][0] && r[d][1] === groove.region[d][1])) : -1;
  const zones = [...checks.regions.filter((_, i) => i !== own), ...dovetailZones(b), ...fingerJointZones(b).map((z) => z.region), ...tenonsOf(b).map((t) => tenonZone(b, t))];
  const meetsFeatures = (bx: Region) => zones.some((r) => boxMeets(bx, r, m.face)) || features.some((x) => featureFloorMeetsBox(view, x, bx, m.face)) || bandsMeet(b, m, bx, bandTypes);
  // A through mortise's EXIT mouth is judged as the entry is (within the opposite face's edges, on kept wood).
  const mouths = isThrough(m) ? [...fr.mouth, ...fr.bottom] : fr.mouth;
  const offFlat = mouths.some((p) => inPlane.some((i) => outside(p, i)))
    || checks.planes.some((q) => mouths.some((p) => below(p, q)))
    || meetsFeatures(box)
    // The step piece, judged as a mortise: its mouth's two tests (bar the exemption at its end) and its own box.
    || (st !== null && (st.mouth.some((p) => inPlane.some((i) => stepOutside(p, i)))
      || stepPlanes.some((q) => st.mouth.some((p) => below(p, q)))
      || meetsFeatures(boxOf([...st.mouth, ...st.bottom]))));
  if (offFlat) out.push('off-flat');

  // A through mortise's exit corners ARE on the opposite face's plane (the exit, not a break-out); every other limit stands.
  const deepAt = (p: V3) => (m.from === 'min' ? p[f]! >= b[m.face] - EPS : p[f]! <= EPS);
  const deep = (p: V3) => !isThrough(m) && deepAt(p);
  const stepCorners = st ? [...st.mouth, ...st.bottom] : [];
  const breaks = corners.some((p) => inPlane.some((i) => outside(p, i)) || deep(p))
    || checks.planes.some((q) => corners.some((p) => below(p, q)))
    // The step is blind always (its depth rule never exempts the far face) and may leave only through its end.
    || stepCorners.some((p) => inPlane.some((i) => stepOutside(p, i)) || deepAt(p))
    || stepPlanes.some((q) => stepCorners.some((p) => below(p, q)));
  if (breaks) out.push('breaks-out');

  const mine = piecesHulls(b, m, fr);
  const others = [
    ...mortisesOf(b).filter((o) => o.id !== m.id && finite(o)).flatMap((o) => piecesHulls(b, o)),
    ...honouredHoles(b).flatMap((h) => holeEnvelope(h).map(boreHull)),
  ];
  if (mine.some((x) => others.some((o) => hullsMeet(x, o)))) out.push('meets');
  return out;
}

/** The fault kinds of `after`'s mortise `id` that `before`'s did not have (the edit rule, inv 67: an edit is refused only for
 *  what it ADDS; kind-level, so a kept `meets` stays editable). A mortise absent from `after` has none; absent from `before`,
 *  all of its faults are added. `afterTypes` (default `bandTypes`) judges `after` with other band types (fu 781: a band TYPE's thickness edit, the part unchanged). */
export function addedMortiseFaults(before: Board, after: Board, id: string, bandTypes?: readonly BandType[], afterTypes: readonly BandType[] | undefined = bandTypes): MortiseFault[] {
  const now = mortisesOf(after).find((m) => m.id === id);
  if (!now) return [];
  const old = mortisesOf(before).find((m) => m.id === id);
  const had = old ? mortiseFaults(before, old, bandTypes) : [];
  return mortiseFaults(after, now, afterTypes).filter((f) => !had.includes(f));
}

/** Whether bore `h` (one hole of a row on `b`, `holeInstances`) meets any of `b`'s mortises (apron tenons spec §6): THE same
 *  conservative test `mortiseFaults`' `meets` uses (the bore's bounding prism along its bit, `boreHull`, against the mortise's
 *  prism, by `hullsMeet`, touching included), read by `holeFaults`, the ONE strict hole decider (inv 50). A mortise with a
 *  non-finite placement has no prism and meets nothing. */
export function boreMeetsMortise(b: Board, h: Hole): boolean {
  const ms = mortisesOf(b).filter(finite);
  if (ms.length === 0) return false;
  const bores = holeEnvelope(h).map(boreHull);
  // Per piece (spec §7.1): a bore meeting a stepped mortise's step meets the mortise.
  return ms.some((m) => piecesHulls(b, m).some((mh) => bores.some((x) => hullsMeet(mh, x))));
}

/*
 * ---- The drawbore pin's bore (drawbore pins spec D1, D4, D5; fu 711) ----
 */

/** Whether a mortise carries a drawbore pin (schema 57; the group is all-or-none, so one key tells). */
export function hasMortisePin(m: Pick<Mortise, 'pinDiameter'>): boolean {
  return m.pinDiameter !== undefined;
}

/** Each bore's offset (two pins spec T1, T3, fu 1063), both halves' ONE rule: one pin, `[pinOffset]`; a PAIR (`pinSpacing`), the
 *  `−` bore then the `+` bore, `pinOffset ∓ pinSpacing/2` (index 0, 1). Absent offset = 0. Across a tenon's width (away from its
 *  `widthFrom`), along a mortise's long span (away from its `alongFrom`). */
function pinBoreOffsets(p: { pinOffset?: number; pinSpacing?: number }): number[] {
  const o = p.pinOffset ?? 0;
  return p.pinSpacing === undefined ? [o] : [o - p.pinSpacing / 2, o + p.pinSpacing / 2];
}

/** Each bore's place (pin stagger spec G1, G3, fu 1064), both halves' ONE rule, `pinBoreOffsets` in step: its `offset` across the
 *  tenon's width / along the mortise's long span, and its `at` along the pin axis (from the shoulder toward the tip / in from the
 *  mouth). One pin, `pinAt`; a PAIR, `pinAt ∓ pinStagger/2` (absent stagger = 0, in line), the `+` bore (index 1) the farther: the
 *  pair's `pinAt` is its MIDPOINT, so one draw serves both bores. A stagger without a spacing places nothing differently (the
 *  loader never keeps one). Undefined `at` when the pin has no `pinAt`. */
export function pinBores(p: { pinAt?: number; pinOffset?: number; pinSpacing?: number; pinStagger?: number }): { offset: number; at: number }[] {
  const a = p.pinAt ?? NaN;
  const g = p.pinSpacing === undefined ? 0 : (p.pinStagger ?? 0) / 2;
  return pinBoreOffsets(p).map((offset, i, all) => ({ offset, at: all.length === 1 ? a : i === 0 ? a - g : a + g }));
}

/** One bore of a pinned mortise at offset `off` and `pinAt`-like depth `along` (index `index`): `mortisePinHoles`' and
 *  `mortisePinAxis`' ONE body. */
function mortiseBore(b: Pick<Board, Dimension>, m: Mortise, off: number, along: number, index: number): Hole | null {
  if (m.pinDiameter === undefined || m.pinAt === undefined || m.pinFrom === undefined) return null;
  const across = acrossOf(m);
  const a = ix(across);
  const fr = mortiseFrame(b, m);
  const centre = at(at(fr.centre, along, fr.axis), off, fr.long);
  centre[a] = m.pinFrom === 'min' ? 0 : b[across];
  const bit: V3 = [0, 0, 0];
  bit[a] = sgn(m.pinFrom);
  const reach = m.pinDepth ?? b[across];
  return { row: `pin:${m.id}`, index, axis: across, dir: sgn(m.pinFrom), centre, radius: m.pinDiameter / 2, depth: reach, through: m.pinDepth === undefined, bit, reach };
}

/**
 * A pinned mortise's bores as `Hole`s (spec D1, D5; two pins spec T3, fu 1063), board-local, NOT judged (`mortisePinFaults` decides;
 * `pinHoles` draws only a clean pin): each a bore of `pinDiameter` whose axis crosses the mortise's centre line `pinAt` in from the
 * mouth (`mortiseFrame`'s centre moved `pinAt` along the axis), at its own offset along the frame's `long` (`pinBoreOffsets`:
 * `pinOffset`, D11, absent = 0, centred on the long span, or a PAIR's `pinOffset ∓ pinSpacing/2`; away from the `alongFrom` end: a
 * mirror flips the flag and the vector, never the number) and its own depth in from the mouth (`pinBores`: `pinAt`, or a STAGGERED
 * pair's `pinAt ∓ pinStagger/2`, pin stagger spec G3, fu 1064), running along the ACROSS dimension (`acrossOf`) from its `pinFrom` face
 * right through the part, or (stopped pin spec S3, fu 1058) a STOPPED pin's `pinDepth` into it, blind (`depth = reach = pinDepth`,
 * `through: false`; the same mouth, its bit into the part). Row `pin:<mortise id>`, so it is never a stored row's; index 0 (one pin,
 * or a pair's `−` bore) and 1 (a pair's `+` bore): two INSTANCES of one row, never a mate. Empty for an unpinned mortise.
 */
export function mortisePinHoles(b: Pick<Board, Dimension>, m: Mortise): Hole[] {
  return pinBores(m).map((p, i) => mortiseBore(b, m, p.offset, p.at, i)).filter((h): h is Hole => h !== null);
}

/** The bore on a pinned mortise's pin AXIS (D11; two pins spec T3, T5): one pin's own bore, or the bore a pair is centred on
 *  (`tenonPinAxis`' twin, the same reason), at `pinAt`, a staggered pair's MIDPOINT (pin stagger spec G3, fu 1064). Its readers
 *  (`pinAcross`, the offset solvers) project the axial component out, so where along the axis it sits is never observed. Null as
 *  `mortisePinHoles` is empty. */
export function mortisePinAxis(b: Pick<Board, Dimension>, m: Mortise): Hole | null {
  return mortiseBore(b, m, m.pinOffset ?? 0, m.pinAt ?? NaN, 0);
}

export type MortisePinFault = 'leaves-mortise' | 'too-wide' | 'off-centre' | 'crowded' | 'stops-short' | 'breaks-out' | 'tilted' | 'meets';

/**
 * Inches: the least wood a STOPPED pin's bore leaves beyond its tip (stopped pin spec S4, fu 1058; Claude's call): 1/16" is the
 * thinnest skin a bench drill stops in without a brad point blowing out through the far face. Less is `breaks-out`; a builder who
 * wants the bore through chooses Through.
 */
export const MIN_PIN_SKIN = 1 / 16;

/** The pin numbers and the mortise's placement are all finite, the side a side (what `mortisePinHoles` needs to be real bores); a
 *  stopped pin's `pinDepth` and a pair's `pinSpacing` finite and positive. */
const pinFinite = (m: Mortise): boolean => [m.pinDiameter, m.pinAt].every((x) => x !== undefined && Number.isFinite(x) && x > 0)
  && Number.isFinite(m.pinOffset ?? 0) && (m.pinDepth === undefined || (Number.isFinite(m.pinDepth) && m.pinDepth > 0))
  && (m.pinSpacing === undefined || (Number.isFinite(m.pinSpacing) && m.pinSpacing > 0)) && Number.isFinite(m.pinStagger ?? 0)
  && finite(m) && (m.pinFrom === 'min' || m.pinFrom === 'max');

/**
 * The distance from a pinned mortise's `pinFrom` face to the mortise's FAR side wall, along the across dimension (stopped pin spec
 * S4, fu 1058): what a stopped pin must bore past to cross the whole tenon. Read off `mortiseFrame`'s corners (mouth and bottom), so
 * it holds for a round-ended (its rectangle: the cheeks are flat across it), stepped (the step runs along `long`) or tilted mortise.
 */
export function pinFarWall(b: Pick<Board, Dimension>, m: Mortise): number {
  const fr = mortiseFrame(b, m);
  const a = ix(acrossOf(m));
  const xs = [...fr.mouth, ...fr.bottom].map((p) => p[a]!);
  return m.pinFrom === 'max' ? b[acrossOf(m)] - Math.min(...xs) : Math.max(...xs);
}

/**
 * THE mortise pin decider (drawbore pins spec D4, D11; two pins spec T4, fu 1063), NEVER a kind of `mortiseFaults` (a mortise fault
 * would unseat the joint, `seatedInMortise`): the pin is judged on its own and a faulted pin draws no bore. Empty for an unpinned
 * mortise. A PAIR (`pinSpacing`) is judged bore by bore, each kind reported once; `stops-short`, `breaks-out` and `tilted` do not
 * depend on where a bore lies (one `pinDepth`, the far wall and the tilt are the same for both: an untilted mortise's frame is a
 * box, and a tilted one is refused outright), so for those both bores are one test; `leaves-mortise` reads each bore's own depth
 * (`pinBores`: a STAGGERED pair's `pinAt ∓ pinStagger/2`, pin stagger spec G4, fu 1064); the pair's place along the long span is
 * judged by the bound on the flat run, `crowded` and `meets` (each bore's own prism, so a stagger counts). In order:
 * - `leaves-mortise`: a bore leaves the mortise along its axis, its `at − r ≤ 0` (it would break into the face's edge; in a groove, the
 *   groove's depth in place of 0: above its floor there is no cheek to bear on, fu 759 G11) or
 *   `at + r ≥ mortiseDepth` (a blind mortise's bottom; on a THROUGH one the far face, where the bore would break out: Claude's
 *   call, beyond the spec's blind-only words); or a pin number or the mortise's placement not finite;
 * - `too-wide`: `pinDiameter ≥ long` (a round-ended mortise's flat run, `long − short`, where the tenon's cheeks are flat); a PAIR:
 *   `pinSpacing + pinDiameter ≥` that flat run (the pair does not fit even centred);
 * - `off-centre` (D11): not too wide, but `|pinOffset| + r ≥` half that flat run (a PAIR: `|pinOffset| + pinSpacing/2 + r`): a
 *   staggered bore would run past it;
 * - `crowded` (two pins spec T4): a PAIR whose `pinSpacing < pinDiameter + MIN_PIN_SKIN`: its two bores meet or leave less than the
 *   skin between them;
 * - `stops-short` (stopped pin spec S4, fu 1058): a STOPPED pin's `pinDepth < pinFarWall + pinDiameter`: the peg must cross the whole
 *   tenon and bear in the far cheek for at least its own diameter (Claude's call: one diameter of bearing, the bench rule for a peg's grip);
 * - `breaks-out` (S4): a stopped pin leaves less than `MIN_PIN_SKIN` of the part beyond its tip, `part[across] − pinDepth < MIN_PIN_SKIN`;
 * - `tilted`: the mortise is tilted or twisted (v1: on a twisted one "square to the long cheeks" is not the across dimension);
 * - `meets`: a bore's bounding prism (`boreHull`) meets a piece of ANOTHER of the part's mortises (`piecesHulls`; its own
 *   mortise is never another), a stored hole's prism (`boardHoles`, `holeEnvelope`), or (D11) ANY bore of ANOTHER pinned mortise
 *   (`mortisePinHoles`' prisms, a pair's two both counting, read RAW: never that pin's own decider, so two crossing pins each
 *   report `meets`, symmetric, and nothing recurses), by `hullsMeet`, touching included. Never its own pair's sibling bore (that
 *   is `crowded`).
 */
export function mortisePinFaults(b: Board, m: Mortise): MortisePinFault[] {
  if (!hasMortisePin(m)) return [];
  const out: MortisePinFault[] = [];
  const d = m.pinDiameter as number;
  const r = d / 2;
  const numbers = pinFinite(m);
  // Each bore at its own depth (pin stagger spec G4, fu 1064): the nearer against the mouth, the farther against the bottom.
  const ats = pinBores(m).map((p) => p.at);
  if (!numbers || Math.min(...ats) - r <= (mortiseGroove(b, m)?.depth ?? 0) + EPS || Math.max(...ats) + r >= mortiseDepth(b, m) - EPS) out.push('leaves-mortise');
  const flat = roundEnded(m) ? m.long - m.short : m.long;
  const sp = m.pinSpacing;
  const half = (sp ?? 0) / 2;
  if (!(d + 2 * half < flat - EPS)) out.push('too-wide');
  else if (!(Math.abs(m.pinOffset ?? 0) + half + r < flat / 2 - EPS)) out.push('off-centre');
  if (sp !== undefined && sp < d + MIN_PIN_SKIN - EPS) out.push('crowded');
  if (m.pinDepth !== undefined && numbers) {
    if (m.pinDepth < pinFarWall(b, m) + d - EPS) out.push('stops-short');
    if (b[acrossOf(m)] - m.pinDepth < MIN_PIN_SKIN - EPS) out.push('breaks-out');
  }
  if ((m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0 || (m.twist ?? 0) !== 0) out.push('tilted');
  if (!numbers) return out;
  const bores = mortisePinHoles(b, m).map(boreHull);
  const others = [
    ...mortisesOf(b).filter((o) => o.id !== m.id && finite(o)).flatMap((o) => piecesHulls(b, o)),
    ...honouredHoles(b).flatMap((h) => holeEnvelope(h).map(boreHull)),
    ...mortisesOf(b).filter((o) => o.id !== m.id && hasMortisePin(o) && pinFinite(o)).flatMap((o) => mortisePinHoles(b, o).map(boreHull)),
  ];
  if (bores.some((bore) => others.some((o) => hullsMeet(bore, o)))) out.push('meets');
  return out;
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
  /**
   * A STEPPED mortise's step piece (spec §4.3; absent — no key — on a step-free one, whose shape is then exactly as before):
   * `stepPiece`'s corners in the main's order, its two inner mouth corners the main mouth's own objects. `end`, present when
   * the step runs out through the part's end (`stepTrim`): its outer corners trimmed onto that end's plane (mouth then
   * bottom, −short then +short), the corners the drawing ends the step at.
   */
  haunch?: { mouth: [V3, V3, V3, V3]; bottom: [V3, V3, V3, V3]; end?: { mouth: [V3, V3]; bottom: [V3, V3] } };
  /**
   * A ROUND-ENDED mortise's DRAWN rings (round-ended mortises spec §4, fu 898; absent — no key — on a square one): `stadiumRings`
   * of `mouth` and `bottom` at `HOLE_SEGMENTS / 2` chords per half circle. Everything drawn or cut away reads them (`drawnMouth`,
   * `drawnBottom`, `mortisePrism`); every judged reader keeps `mouth` and `bottom`, the rectangle (inv 67).
   */
  round?: { mouth: V3[]; bottom: V3[] };
  /** A FLARED mortise (flared mortises spec M4; absent, no key, on a straight one): `bottom` reaches further along `long` than `mouth`. */
  flared?: true;
  /** A pinned mortise's windows (fu 1122, `withCrossings`; set in `partGeometry` only): every loop where one of its pins meets
   *  a long wall (the same arrays as the pin's `crossing`). Absent (no key) on every other shape. */
  windows?: readonly (readonly V3[])[];
  /** A mortise in a GROOVE's floor (fu 759; absent, no key, on every other): the axis and the coordinate of the floor its mouth lies on, and the
   *  groove's own walls. A mouth edge on one of them is no crease (inv 16): the mortise's wall goes on from the groove's (`flushEdge`). */
  groove?: { floor: readonly [number, number]; walls: readonly (readonly [number, number])[] };
}

/** Whether a line lies where a grooved mortise's wall goes on, flat, from its groove's (fu 759, inv 16): both ends on the floor and on one of the
 *  groove's walls. Always false for a mortise in no groove. */
export function flushEdge(s: MortiseShape, A: readonly number[], E: readonly number[]): boolean {
  if (!s.groove) return false;
  const on = ([i, c]: readonly [number, number]) => Math.abs(A[i]! - c) <= EPS && Math.abs(E[i]! - c) <= EPS;
  return on(s.groove.floor) && s.groove.walls.some(on);
}


/** The DRAWN mouth ring: a round-ended mortise's stadium, else `mouthRing` (a stepped one's whole opening; a plain one's mouth). */
export function drawnMouth(s: MortiseShape): readonly V3[] {
  return s.round?.mouth ?? mouthRing(s);
}
/** The DRAWN bottom ring (a through mortise's exit): a round-ended mortise's stadium, else the rectangle's `bottom`. */
export function drawnBottom(s: MortiseShape): readonly V3[] {
  return s.round?.bottom ?? s.bottom;
}

/** Every drawn mortise's shape, in stored order (`builtMortises`: a faulted one is still drawn). One whose prism has no
 *  finite, positive size (a `size` fault: nothing to draw) is left out. A step whose own size is faulted (not positive, or
 *  as deep as its mortise) is not drawn: the shape is the main piece alone. */
export function mortiseShapes(b: Board): MortiseShape[] {
  const out: MortiseShape[] = [];
  for (const m of builtMortises(b)) {
    if (!(m.long > 0 && m.short > 0 && (isThrough(m) || (m.depth as number) > 0)) || !finite(m)) continue;
    const face = mortiseFrame(b, m);
    // In a groove the wood begins at its floor (fu 759): the mouth is drawn there, the bottom where it always was.
    const g = mortiseGroove(b, m);
    const wall = (p: V3): V3 => { const q = ontoFloor(p, m, g!); q[ix(m.face)] = p[ix(m.face)]!; return q; };
    const fr = g ? { ...face, mouth: face.mouth.map((p) => ontoFloor(p, m, g)) as MortiseFrame['mouth'], bottom: face.bottom.map(wall) as MortiseFrame['bottom'] } : face;
    const { mouth, bottom } = fr;
    if (![...mouth, ...bottom].every((p) => p.every(Number.isFinite))) continue;
    const shape: MortiseShape = { id: m.id, mouth, bottom, through: isThrough(m) };
    if (g) {
      const walls = DIMENSION_ORDER.flatMap((d) => (d === m.face ? [] : g.region[d].filter((w) => w > EPS && w < b[d] - EPS).map((w) => [ix(d), w] as const)));
      shape.groove = { floor: [ix(m.face), mouth[0][ix(m.face)]!], walls };
    }
    if (isFlared(m)) shape.flared = true;
    if (roundEnded(m) && !hasStep(m)) shape.round = stadiumRings(mouth, bottom, HOLE_SEGMENTS / 2);
    // A step no deeper than its groove is the groove itself: nothing more is cut (G13).
    if (stepUsable(b, m) && !(g && (m.haunchDepth as number) <= g.depth + EPS)) {
      const whole = stepPiece(face, m);
      // Its two inner mouth corners stay the main mouth's own objects.
      const inner = m.haunchSide === 'max' ? [1, null, null, 2] : [null, 0, 3, null];
      const piece = g ? { mouth: whole.mouth.map((p, i) => (inner[i] === null ? ontoFloor(p, m, g) : mouth[inner[i]!]!)) as Quad, bottom: whole.bottom.map(wall) as Quad } : stepPiece(fr, m);
      if ([...piece.mouth, ...piece.bottom].every((p) => p.every(Number.isFinite))) {
        const end = stepTrim(b, m, piece);
        shape.haunch = end ? { ...piece, end } : piece;
      }
    }
    out.push(shape);
  }
  return out;
}

/**
 * A stepped shape's corners by ROLE (spec §4.3), for the readers that draw it, per short side (−short, then +short): `F` the
 * main mouth's FAR corner (the end away from the step), `J` the shared corner (the main mouth's, on the step's end), `Fb` and
 * `Jb` their main-bottom corners, `K` the step floor's inner corner (on the main's `J`→`Jb` edge, `haunchDepth` down), `X` and
 * `Xb` the step's outer mouth and floor corners (trimmed onto the part's end when `trimmed` and the shape carries `end`).
 * `shared` is the main's side (mouth edge index) the step opens: 1 on a `max` step, 3 on a `min` one; `outer` the step's
 * own outer side, the same index.
 */
export interface StepRoles {
  sides: [StepSide, StepSide];
  shared: 1 | 3;
}
export interface StepSide { F: V3; J: V3; Fb: V3; Jb: V3; K: V3; X: V3; Xb: V3 }
export function stepRoles(s: MortiseShape, trimmed: boolean): StepRoles | null {
  const h = s.haunch;
  if (!h) return null;
  const max = h.mouth[0] === s.mouth[1];
  const [fm, jm, ki, xi] = max ? [[0, 3], [1, 2], [0, 3], [1, 2]] : [[1, 2], [0, 3], [1, 2], [0, 3]];
  const cut = trimmed ? h.end : undefined;
  const side = (k: 0 | 1): StepSide => ({
    F: s.mouth[fm[k]!]!, J: s.mouth[jm[k]!]!, Fb: s.bottom[fm[k]!]!, Jb: s.bottom[jm[k]!]!, K: h.bottom[ki[k]!]!,
    X: cut ? cut.mouth[k] : h.mouth[xi[k]!]!, Xb: cut ? cut.bottom[k] : h.bottom[xi[k]!]!,
  });
  return { sides: [side(0), side(1)], shared: max ? 1 : 3 };
}

const rings = new WeakMap<MortiseShape, [V3, V3, V3, V3]>();
/**
 * The whole opening on the entry face as ONE quadrilateral ring, in the main's corner order (spec §7.2): the mouth itself (the
 * SAME array) on a step-free mortise; a stepped one's main far corners and the step's outer ones — the two mouths share an edge
 * and lie in one parallelogram, so the shared corners sit on its long edges and are NOT ring vertices (earcut drops a
 * collinear ring vertex; the walls take no vertex there either). A step run out through the end: its trimmed corners. Memoised.
 */
export function mouthRing(s: MortiseShape): [V3, V3, V3, V3] {
  if (!s.haunch) return s.mouth;
  let r = rings.get(s);
  if (!r) {
    const { sides: [lo, hi], shared } = stepRoles(s, true)!;
    r = shared === 1 ? [lo.F, lo.X, hi.X, hi.F] : [lo.X, lo.F, hi.F, hi.X];
    rings.set(s, r);
  }
  return r;
}

const prisms = new WeakMap<MortiseShape, Plane[]>();

/**
 * The mortise's DRAWN prism as half-spaces whose kept sides are its inside, in `holePrism`'s form (holes.ts): one side plane per
 * ring edge (side i through ring vertices i and i+1 and parallel to the axis, exact; four on a rectangle, a ROUND-ENDED mortise's
 * stadium its N, fu 898), then the mouth's cap, then the bottom's — each
 * cap pushed OUT by PRISM_EPS, so a face lying on the mouth's plane is inside it and `minusPrism` opens it. Memoised per shape.
 * A stepped mortise's MAIN piece; its step is `stepPrism`.
 */
export function mortisePrism(s: MortiseShape): Plane[] {
  const hit = prisms.get(s);
  if (hit) return hit;
  // The MAIN piece's prism (a stepped mortise's step is `stepPrism`), so never `drawnMouth`, which is a stepped one's whole opening.
  const out = s.round ? prismPlanes(s.round.mouth, s.round.bottom) : prismPlanes(s.mouth, s.bottom);
  prisms.set(s, out);
  return out;
}

const stepPrisms = new WeakMap<MortiseShape, Plane[] | null>();
/** The step piece's half-spaces (spec §4.3), `mortisePrism`'s form and order (its untrimmed corners), or null without a step.
 *  Memoised per shape. Its side through the shared corners lies on the main's long-end side plane, facing the other way. */
export function stepPrism(s: MortiseShape): Plane[] | null {
  let hit = stepPrisms.get(s);
  if (hit === undefined) { hit = s.haunch ? prismPlanes(s.haunch.mouth, s.haunch.bottom) : null; stepPrisms.set(s, hit); }
  return hit;
}

const uppers = new WeakMap<MortiseShape, Plane[]>();
/** A stepped mortise's UPPER prism: the two pieces together over `[0, haunchDepth]` (the untrimmed `mouthRing`, the step's
 *  depth), convex, so the shared face's interior there lies strictly inside it (the air tests). Memoised per shape. */
function upperPrism(s: MortiseShape): Plane[] {
  let hit = uppers.get(s);
  if (!hit) {
    const h = s.haunch!;
    const { sides: [lo, hi], shared } = stepRoles(s, false)!;
    const ring: Quad = shared === 1 ? [lo.F, lo.X, hi.X, hi.F] : [lo.X, lo.F, hi.F, hi.X];
    const dz: V3 = [h.bottom[0][0] - h.mouth[0][0], h.bottom[0][1] - h.mouth[0][1], h.bottom[0][2] - h.mouth[0][2]];
    hit = prismPlanes(ring, ring.map((p) => at(p, 1, dz)) as Quad);
    uppers.set(s, hit);
  }
  return hit;
}

/**
 * Whether a convex face polygon meets the mortise's prism: holes' `holeTouches` rule — a box reject (a mortise prism carries
 * no `prismInfo` box for `touchesPrism`), then the prism's own planes as separators — plus the polygon's OWN plane as a
 * separator. Without the box reject and the own-plane test, a twisted mortise's prism is judged to touch a neighbouring face no prism plane
 * separates it from, which splits that face for nothing (T-junctions: the stool leg's watertight case, measured; either
 * extra separator alone clears it). All are sound: each can only fail to separate. Touching (within HOLE_EPS) is meeting.
 */
export function mortiseTouches(s: MortiseShape, poly: V3[]): boolean {
  // A stepped mortise (spec §4.3): both pieces' corners in the two separators, then either piece's planes.
  const corners = s.haunch ? [...s.mouth, ...s.bottom, ...s.haunch.mouth, ...s.haunch.bottom] : [...s.mouth, ...s.bottom];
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
  return prismTouches(mortisePrism(s), poly) || (s.haunch !== undefined && prismTouches(reachPrism(s), poly));
}

const reaches = new WeakMap<MortiseShape, Plane[]>();
/** The step's prism as `mortiseTouches` reads it: `stepPrism`, its OUTER side pushed out by PRISM_EPS when the step runs out
 *  through the end (`haunch.end`), so the end face a FLUSH step's outer side lies on is reached and opened, as a cap's plane
 *  is. Memoised per shape. */
export function reachPrism(s: MortiseShape): Plane[] {
  const sp = stepPrism(s)!;
  if (!s.haunch!.end) return sp;
  let hit = reaches.get(s);
  if (!hit) {
    const outer = s.haunch!.mouth[0] === s.mouth[1] ? 1 : 3;
    hit = sp.map((q, i) => (i === outer ? { n: q.n, d: q.d + PRISM_EPS } : q));
    reaches.set(s, hit);
  }
  return hit;
}

/** "The mouth is air" (holes' `insideHole` rule, spec §5.2): strictly within the section (the walls are wood) and between
 *  the caps, CLOSED (a point on the mouth's plane over the opening is air). The probes' test (`stockProbe`, line-face hits);
 *  `insideMortise` is the strict interior. A stepped one's step is air too, by its UPPER prism (`upperPrism`: the two pieces
 *  over `[0, haunchDepth]`), so the shared face's interior there reads as the air it is. The caps' tolerance is the prism's
 *  own: `mortisePrism`'s caps are already pushed OUT by PRISM_EPS (1e-7, so a face ON the mouth's plane is inside), and the
 *  `>= -EPS` here adds HOLE_EPS on top; the sides take no push and are strict by EPS (fu 729). */
export function inMortiseAir(s: MortiseShape, p: readonly number[]): boolean {
  const air = (q: Plane[]) => {
    const at = (i: number) => q[i]!.n[0] * p[0]! + q[i]!.n[1] * p[1]! + q[i]!.n[2] * p[2]! + q[i]!.d;
    // Every plane but the last two is a side (4 on a rectangle, a stadium's N); the last two are the caps.
    for (let i = 0; i < q.length - 2; i += 1) if (!(at(i) > EPS)) return false;
    return at(q.length - 2) >= -EPS && at(q.length - 1) >= -EPS;
  };
  return air(mortisePrism(s)) || (s.haunch !== undefined && air(upperPrism(s)));
}

/** Whether the mortise lies wholly in the stock: no `off-flat` and no `breaks-out` (holes' `holeInStock` rule), and a stepped
 *  one's step strictly inside its end (`stepInStock`: the exemption lets a fault-free step leave through the end, and such a
 *  step is NOT in the stock). A clean one's walls and bottom are inside the hole-free bodies, so they are drawn whole and are
 *  always hidden on paper. `bandTypes`: the document's (without them any band reads as off-flat, `bandsMeet`'s conservative rule). */
export function mortiseInStock(b: Board, id: string, bandTypes?: readonly BandType[]): boolean {
  const m = mortisesOf(b).find((x) => x.id === id);
  if (!m) return false;
  const f = mortiseFaults(b, m, bandTypes);
  return !f.includes('off-flat') && !f.includes('breaks-out') && stepInStock(b, m);
}

/**
 * How a drawn mortise is drawn, its faults computed ONCE (review fix 3; inv 50, rebuild performance): `clean` is
 * `mortiseInStock` (drawn whole), `runsOut` a fault-free one whose step runs out through the part's end, trimmed there
 * (`MortiseShape.haunch.end`: drawn EXACTLY to the trim, spec §7.2, not clipped as a faulted one is). The step's corners are
 * the shape's own (no frame rebuilt). `bandTypes` as `mortiseInStock`'s.
 */
export function mortiseDrawState(b: Board, s: MortiseShape, bandTypes?: readonly BandType[]): { clean: boolean; runsOut: boolean } {
  const m = mortisesOf(b).find((x) => x.id === s.id);
  if (!m) return { clean: false, runsOut: false };
  const f = mortiseFaults(b, m, bandTypes);
  if (f.includes('off-flat') || f.includes('breaks-out')) return { clean: false, runsOut: false };
  const inside = !s.haunch || stepInStock(b, m, s.haunch);
  return { clean: inside, runsOut: !inside && s.haunch?.end !== undefined };
}

/** The prism's board-local box, from its shape (`mortiseRegion`'s, without the frame; a stepped one's step piece included). */
export function shapeRegion(s: MortiseShape): Region {
  return boxOf(s.haunch ? [...s.mouth, ...s.bottom, ...s.haunch.mouth, ...s.haunch.bottom] : [...s.mouth, ...s.bottom]);
}

/**
 * A mortise's lines, board-local (apron tenons spec §5.2; inv 16: a line sits on a feature that is drawn): its MOUTH outline,
 * its four WALL edges and its BOTTOM outline. A clean mortise's are its corners' own (the shape's arrays). A faulted one's are
 * each clipped to the stock — the box and every angle cut's kept side (`stockChecks`' planes) — so a mouth run off the flat
 * across an end cut, or a bottom through a face, draws no line in air; a segment wholly outside draws nothing. Rectangular
 * cuts and curves are not clipped against (their waste is judged by `off-flat` and noted, as holes' walls are).
 *
 * A STEPPED mortise (spec §7.2, inv 16: a line only where an edge is): `mouth` is the main mouth's outline WITHOUT the edge it
 * shares with the step (that edge has air on both sides), `step` the step mouth's other three edges — together the combined
 * mouth outline; `walls` the creases actually there: the main's two far corners from the mouth, its two shared corners from
 * the step's FLOOR down (above it the two pieces' side walls are one flat wall), the step's two outer corners; `bottom` the
 * main's floor (blind) and the step's (its inner edge is a crease against the main's end wall). A step run out through the
 * end (`haunch.end`) ends at its trimmed corners. `step` is `[]` on a step-free mortise.
 */
export function mortiseLines(b: Board, s: MortiseShape, clean: boolean): { mouth: [V3, V3][]; walls: [V3, V3][]; bottom: [V3, V3][]; exit: [V3, V3][]; step: [V3, V3][] } {
  const loop = (q: readonly V3[]) => q.map((p, i) => [p, q[(i + 1) % q.length]!] as [V3, V3]);
  const r = stepRoles(s, true);
  // A through mortise has an EXIT outline instead of a bottom (the bottom list is then empty).
  // A ROUND-ENDED mortise (fu 898, inv 16): its stadium rims only, as a hole's (the walls meet tangentially: no crease to draw).
  const raw = s.round ? {
    mouth: loop(s.round.mouth), walls: [] as [V3, V3][],
    bottom: s.through ? [] : loop(s.round.bottom), exit: s.through ? loop(s.round.bottom) : [], step: [] as [V3, V3][],
  } : !r ? {
    mouth: loop(s.mouth), walls: s.mouth.map((p, i) => [p, s.bottom[i]!] as [V3, V3]),
    bottom: s.through ? [] : loop(s.bottom), exit: s.through ? loop(s.bottom) : [], step: [] as [V3, V3][],
  } : (() => {
    const [lo, hi] = r.sides;
    return {
      mouth: loop(s.mouth).filter((_, i) => i !== r.shared),
      walls: [[lo.F, lo.Fb], [lo.K, lo.Jb], [hi.K, hi.Jb], [hi.F, hi.Fb], [lo.X, lo.Xb], [hi.X, hi.Xb]] as [V3, V3][],
      bottom: [...(s.through ? [] : loop(s.bottom)), ...loop([lo.K, lo.Xb, hi.Xb, hi.K])],
      exit: s.through ? loop(s.bottom) : [],
      // A step run out through the end: its trimmed outer edge lies on the stock's edge across the slot, in air (inv 16).
      step: (s.haunch!.end ? [[lo.J, lo.X], [hi.X, hi.J]] : [[lo.J, lo.X], [lo.X, hi.X], [hi.X, hi.J]]) as [V3, V3][],
    };
  })();
  if (s.groove) for (const k of ['mouth', 'step'] as const) raw[k] = raw[k].filter(([A, E]) => !flushEdge(s, A, E));
  if (clean) return raw;
  const planes = stockPlanes(b);
  const clip = (segs: [V3, V3][]) => segs.flatMap(([A, E]) => { const c = clipSegment(planes, A, E); return c ? [c] : []; });
  return { mouth: clip(raw.mouth), walls: clip(raw.walls), bottom: clip(raw.bottom), exit: clip(raw.exit), step: clip(raw.step) };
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

/** Whether two mortises agree: every flag exactly, every number to 1e-9 (`MORTISE_FIELDS`; an absent tilt or twist reads 0,
 *  as `mortiseFor` omits a zero). Never exact equality: independently computed mortises differ by ulps (Task 8 review). */
export function mortisesAgree(a: Omit<Mortise, 'id'>, b: Omit<Mortise, 'id'>): boolean {
  return (Object.keys(MORTISE_FIELDS) as (keyof typeof MORTISE_FIELDS)[]).every((k) => {
    const x = a[k];
    const y = b[k];
    if (typeof x === 'string' || typeof y === 'string') return x === y;
    if (typeof x === 'boolean' || typeof y === 'boolean') return x === y;
    return Math.abs((x ?? 0) - (y ?? 0)) <= 1e-9;
  });
}

/** Mortise `m` of part `b` as stored from its OTHER face (fu 1131): the same hole, only `from` turned, a pin's `pinAt` counted from the
 *  new mouth and its stagger's sign turned (both run along the axis from the mouth). Its own inverse. Null when the hole is not the
 *  same from both faces, or not exactly written so: blind, stepped, flared, tilted or twisted. */
export function fromOtherFace(b: Pick<Board, Dimension>, m: Mortise): Mortise | null {
  if (!isThrough(m) || hasStep(m) || isFlared(m) || [m.tiltAlong, m.tiltAcross, m.twist].some((x) => (x ?? 0) !== 0)) return null;
  return { ...m, from: m.from === 'min' ? 'max' : 'min', ...(m.pinAt !== undefined ? { pinAt: mortiseDepth(b, m) - m.pinAt } : {}),
    ...(m.pinStagger !== undefined ? { pinStagger: -m.pinStagger } : {}) };
}

/** Two mortises of part `b` the SAME BOX (fu 931, final review I1; shared since fu 940): `mortisesAgree` once each is written from its `'min'` side along
 *  and across (a mirror flips a flag and writes `extent − station`; the box is the same), so a mirrored link-mate's mortise reuses. */
export function sameMortiseBox(b: Board, x: Mortise, y: Mortise): boolean {
  const canon = (m: Mortise): Mortise => {
    const across = DIMENSION_ORDER.find((d) => d !== m.face && d !== m.along)!;
    return {
      ...m,
      ...(m.alongFrom === 'max' ? { alongFrom: 'min' as const, station: b[m.along] - m.station } : {}),
      ...(m.acrossFrom === 'max' ? { acrossFrom: 'min' as const, inset: b[across] - m.inset } : {}),
    };
  };
  return mortisesAgree(canon(x), canon(y));
}
