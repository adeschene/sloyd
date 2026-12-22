import type { Board, CutFrom, Dimension, Region, RectTenon } from './types';
import { DIMENSION_ORDER } from './geometry';
import { angleCutRemovesNothing, keptHalfSpace, touchedRegion, type V3 } from './angleCuts';
import { endCutOf, featuresMeeting, tenonAt, tenonsOf, tenonZone } from './roundTenons';
import { dovetailJointZones } from './dovetails';
import { fingerJointZones } from './boxJoints';
import type { JointZone } from './jointClear';
import { profileView } from './profiles';
import { EPS } from './tolerance';
import { stadiumRings } from './hulls';
import { HOLE_SEGMENTS, type Hole } from './holes';
import { MIN_PIN_SKIN, pinBores } from './mortises';
import { reachedRegion } from './cuts';

/**
 * Every field of `RectTenon` that decides "same tenon": all but `id` (apron tenons spec §3.1). A TABLE CHECKED AGAINST THE
 * TYPE (invariant 40's pattern): a new `RectTenon` field fails `tsc` here until it is listed.
 */
export const RECT_TENON_FIELDS = {
  end: true, length: true, width: true, widthFrom: true, widthInset: true, thickness: true, thicknessFrom: true, thicknessInset: true,
  wedges: true, wedgeDepth: true, wedgeKerf: true, wedgeMaterial: true, wedgeFat: true, haunchFrom: true, haunchInset: true, haunchLength: true, ends: true, pinDiameter: true, pinAt: true, pinOffset: true, pinSpacing: true, pinStagger: true, flare: true,
} as const satisfies Record<Exclude<keyof RectTenon, 'id'>, true>;

const KEYS = Object.keys(RECT_TENON_FIELDS) as (keyof typeof RECT_TENON_FIELDS)[];
/** The fields every tenon has, in the positional form of schema 37; a later field is appended BY NAME and only when present
 *  (the `HOLE_FIELDS` head precedent, inv 40), so an entry without them keeps its old string. */
const OPTIONAL_KEYS = ['wedges', 'wedgeDepth', 'wedgeKerf', 'haunchFrom', 'haunchInset', 'haunchLength', 'ends', 'wedgeMaterial', 'wedgeFat', 'pinDiameter', 'pinAt', 'pinOffset', 'pinSpacing', 'pinStagger', 'flare'] as const;
const BASE_KEYS = KEYS.filter((k): k is Exclude<typeof k, (typeof OPTIONAL_KEYS)[number]> => !(OPTIONAL_KEYS as readonly string[]).includes(k));

/** One tenon's comparable values as a string, exact: `String()` round-trips a double, and `-0` is told apart from 0. */
export function rectTenonValues(t: Omit<RectTenon, 'id'>): string {
  const text = (v: unknown) => (typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v));
  return [...BASE_KEYS.map((k) => text(t[k])), ...OPTIONAL_KEYS.filter((k) => t[k] !== undefined).map((k) => `${k}=${text(t[k])}`)].join('|');
}

/** Exact equality on every RECT_TENON_FIELDS field (stored values, invariant 18). */
export function sameRectTenon(a: Omit<RectTenon, 'id'>, b: Omit<RectTenon, 'id'>): boolean {
  return rectTenonValues(a) === rectTenonValues(b);
}

/** Whether the tenon carries a haunch (schema 38; the group is all-or-none, so one key tells). */
export function hasHaunch(t: Pick<RectTenon, 'haunchFrom'>): boolean {
  return t.haunchFrom !== undefined;
}

/** A copy that is not the same object, so no two parts ever hold one tenon. */
export function copyRectTenon(t: RectTenon): RectTenon {
  return { ...t };
}

const NONE: readonly RectTenon[] = [];

/** Canonical order: `min` first. */
const byEnd = (p: RectTenon, q: RectTenon) => (p.end === q.end ? 0 : p.end === 'min' ? -1 : 1);

/** The part's rectangular tenons, canonical order; an absent key reads as none. */
export function rectTenonsOf(b: Pick<Board, 'rectTenons'>): readonly RectTenon[] {
  return b.rectTenons ?? NONE;
}

export function hasRectTenons(b: Pick<Board, 'rectTenons'>): boolean {
  return (b.rectTenons?.length ?? 0) > 0;
}

/** The rectangular tenon on an end of the part's length, if any. */
export function rectTenonAt(b: Pick<Board, 'rectTenons'>, end: RectTenon['end']): RectTenon | undefined {
  return b.rectTenons?.find((t) => t.end === end);
}

/** The part with these tenons, `min` first. An empty list REMOVES the key (a tenon-free part has none: never `[]`, never
 *  `undefined`). */
export function withRectTenons<B extends Pick<Board, 'rectTenons'>>(b: B, ts: readonly RectTenon[]): B {
  const { rectTenons: _drop, ...rest } = b;
  if (ts.length === 0) return rest as B;
  return { ...rest, rectTenons: [...ts].sort(byEnd) } as B;
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** Rectangular tenons reflected along dimension `d` (apron tenons spec §3.1, inv 44): a FLAG FLIP, never arithmetic. Along the
 *  length each `end` swaps and the list is re-sorted, `min` first; along the width the `widthFrom` flips (and the haunch's `haunchFrom` with it; its inset and length are
 *  side-relative and stay), along the thickness the `thicknessFrom`. The SAME array comes back when there is nothing to change. Its own inverse. */
export function mirrorRectTenons(ts: RectTenon[], d: Dimension): RectTenon[] {
  if (ts.length === 0) return ts;
  if (d === 'length') return ts.map((t): RectTenon => ({ ...t, end: flip(t.end) })).sort(byEnd);
  if (d === 'width') return ts.map((t): RectTenon => ({ ...t, widthFrom: flip(t.widthFrom), ...(t.haunchFrom !== undefined ? { haunchFrom: flip(t.haunchFrom) } : {}) }));
  return ts.map((t): RectTenon => ({ ...t, thicknessFrom: flip(t.thicknessFrom) }));
}

/**
 * A part's rectangular tenons lowered back through ONE mirror along `d` (treeEdit's lowerTenons, inv 44, 46):
 * `mirrorRectTenons`, its own inverse; a tenon equal to the stored one with the same id maps back to THAT object, and when
 * all are reused, the stored array (an untouched list is never rewritten). A draft with none adds no key.
 */
export function lowerRectTenons(stored: RectTenon[] | undefined, draft: Pick<Board, 'rectTenons'>, d: Dimension): { rectTenons?: RectTenon[] } {
  if (!draft.rectTenons || draft.rectTenons.length === 0) return {};
  const byId = new Map((stored ?? []).map((t) => [t.id, t]));
  const out = mirrorRectTenons(draft.rectTenons, d).map((t) => {
    const s = byId.get(t.id);
    return s && sameRectTenon(s, t) ? s : t;
  });
  return { rectTenons: stored && out.length === stored.length && out.every((t, i) => t === stored[i]) ? stored : out };
}

// ---- The shape and the faults (apron tenons spec §3.2, §3.4) --------------------------------------------------------------

type Plane = { n: V3; d: number };
const other = (e: RectTenon['end']): RectTenon['end'] => (e === 'min' ? 'max' : 'min');

/** The tip plane, wood on `n·x + d ≥ 0`: the end face (square) or the end's ONE end miter's kept half-space (`endCutOf`,
 *  unit `n`); null for any other end (no tip: the `end` fault). */
function tipPlane(b: Pick<Board, Dimension | 'angleCuts'>, end: RectTenon['end']): Plane | null {
  const c = endCutOf(b, end);
  if (c === 'other') return null;
  if (c) return keptHalfSpace(b, c);
  return end === 'max' ? { n: [-1, 0, 0], d: b.length } : { n: [1, 0, 0], d: 0 };
}

/**
 * The shoulder plane (spec §3.2): the tip plane moved `length` back along the length axis, so every line parallel to the
 * length runs exactly `length` from shoulder to tip. The half-space `n·x + d ≥ 0` is the side the main stock keeps; `n` is
 * the tip's own (the two planes are parallel). Null on an end with no tip (`endCutOf` says `'other'`: faulted, builds
 * nothing).
 */
export function shoulderPlane(b: Pick<Board, Dimension | 'angleCuts'>, t: Pick<RectTenon, 'end' | 'length'>): Plane | null {
  const tip = tipPlane(b, t.end);
  if (!tip) return null;
  // Moving the plane by `length` along x changes `n·x` by `|n_x|·length` toward the wood: inward at either end.
  return { n: tip.n, d: tip.d - Math.abs(tip.n[0]) * t.length };
}

/** The tenon's section: its `[lo, hi]` across the width and the thickness (each placed by its side flag and inset). */
export function sectionOf(b: Pick<Board, 'width' | 'thickness'>, t: RectTenon): { width: [number, number]; thickness: [number, number] } {
  const span = (dim: number, from: CutFrom, inset: number, size: number): [number, number] =>
    (from === 'min' ? [inset, inset + size] : [dim - inset - size, dim - inset]);
  return {
    width: span(b.width, t.widthFrom, t.widthInset, t.width),
    thickness: span(b.thickness, t.thicknessFrom, t.thicknessInset, t.thickness),
  };
}

/** Whether a tenon is a SLIDING DOVETAIL's tail (sliding dovetails spec S1, schema 90). */
export function isTail(t: Pick<RectTenon, 'flare'>): boolean {
  return t.flare !== undefined;
}

/** How thick a tenon is AT ITS SHOULDER: a tail's neck, `thickness` for every other tenon. */
export function neckOf(t: Pick<RectTenon, 'flare' | 'length' | 'thickness'>): number {
  return t.flare === undefined ? t.thickness : t.thickness - 2 * t.flare * t.length;
}

/** The section RECTANGLE's four sides as half-spaces, `n·x + d ≥ 0` inside: width min, width max, thickness min, thickness max.
 *  The haunch reads it whatever the ends (a round tenon has no haunch: the `round-haunch` fault). A TAIL's two thickness planes lean by
 *  its `flare` (sliding dovetails spec S2): the full section at the tip, the neck at the shoulder. */
function rectSectionPlanes(b: Pick<Board, Dimension>, t: RectTenon): Plane[] {
  const s = sectionOf(b, t);
  if (t.flare !== undefined) {
    const e = t.end === 'max' ? 1 : -1, tip = t.end === 'max' ? b.length : 0;
    const len = Math.hypot(1, t.flare), nx = (e * t.flare) / len;
    return [
      { n: [0, 1, 0], d: -s.width[0] }, { n: [0, -1, 0], d: s.width[1] },
      { n: [nx, 0, 1 / len], d: -s.thickness[0] / len - nx * tip }, { n: [nx, 0, -1 / len], d: s.thickness[1] / len - nx * tip },
    ];
  }
  return [
    { n: [0, 1, 0], d: -s.width[0] }, { n: [0, -1, 0], d: s.width[1] },
    { n: [0, 0, 1], d: -s.thickness[0] }, { n: [0, 0, -1], d: s.thickness[1] },
  ];
}

/**
 * The tenon's section OUTLINE (round-edged cut tenons spec §4, fu 926), as `[width, thickness]` points winding counter-clockwise:
 * the rectangle's four corners for a square tenon; for a ROUND one (`ends: 'round'`) the stadium `stadiumRings` builds on that
 * rectangle at `HOLE_SEGMENTS / 2` chords per half circle (the LONGER side's ends rounded; a square section a circle), so a round
 * tenon is exactly as faceted as the round mortise it seats in (the same rectangle, the same vertex angles: flush).
 */
export function tenonSectionRing(b: Pick<Board, 'width' | 'thickness'>, t: RectTenon): [number, number][] {
  const s = sectionOf(b, t);
  const [w0, w1] = s.width, [t0, t1] = s.thickness;
  if (t.ends !== 'round') return [[w0, t0], [w1, t0], [w1, t1], [w0, t1]];
  const quad = (x: number): V3[] => [[x, w0, t0], [x, w1, t0], [x, w1, t1], [x, w0, t1]];
  const ring = stadiumRings(quad(0), quad(1), HOLE_SEGMENTS / 2).mouth.map((p) => [p[1], p[2]] as [number, number]);
  const signed = ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]!; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  return signed < 0 ? ring.reverse() : ring;
}

/** The tenon's section sides as half-spaces, `n·x + d ≥ 0` inside, THE section the bodies, the waste and the surface test read:
 *  `rectSectionPlanes` for a square tenon (byte for byte as before); for a round one, one plane per `tenonSectionRing` edge
 *  (each parallel to the length axis). */
export function tenonHalfSpaces(b: Pick<Board, Dimension>, t: RectTenon): Plane[] {
  if (t.ends !== 'round') return rectSectionPlanes(b, t);
  const ring = tenonSectionRing(b, t);
  return ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length]!;
    const ey = q[0] - p[0], ez = q[1] - p[1];
    const l = Math.hypot(ey, ez);
    const n: V3 = [0, -ez / l, ey / l];   // the left of a counter-clockwise edge: inward
    return { n, d: -(n[1] * p[0] + n[2] * p[1]) };
  });
}

/**
 * Whether a board-local point lies on a tenon's SURFACE (controller ruling R2, round tenons' `onTenonSurface` for the
 * rectangular one): on the end's side of the shoulder plane (closed) and on the boundary of its section — inside all four
 * section sides and on at least one, within `eps`. That holds for the tenon's four sides, its shoulder outline and its tip's
 * outline; never for the stock's own outline at the shoulder, which lies outside the section (both shoulders are positive:
 * the `size` fault). `t` must build (`builtRectTenons`).
 */
export function onRectTenonSurface(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon, p: readonly number[], eps: number): boolean {
  const sh = shoulderPlane(b, t);
  if (!sh) return false;
  const g = (q: Plane) => q.n[0] * p[0]! + q.n[1] * p[1]! + q.n[2] * p[2]! + q.d;
  if (g(sh) > eps) return false;
  const sides = tenonHalfSpaces(b, t).map(g);
  return sides.every((x) => x >= -eps) && sides.some((x) => Math.abs(x) <= eps);
}

/**
 * A part's rect-tenon WASTE as a point test (controller ruling, Task 4 fix 1; inv 16): a board-local point strictly on an end's
 * side of a BUILT tenon's shoulder plane and strictly outside its section is air (the stock the shoulder cuts away). A wedged
 * tenon's KERFS are air too (through-tenons spec §7.2, final review item 2): strictly past the kerf bottom (`kerfBottomPlane`)
 * and strictly inside a gap between two of `kerfSlabs`' slabs across the width (the tip side of the tip plane is past the stock
 * anyway). The shoulder face, the tenon's surface, the kerf walls and the kerf bottom are wood (closed). Null for a part with
 * none building, which probes as before; a kerf-free tenon tests exactly as before.
 */
export function rectTenonWaste(b: Board): ((p: readonly number[]) => boolean) | null {
  if (!b.rectTenons) return null;
  const built = builtRectTenons(b);
  if (built.length === 0) return null;
  const tests = built.map((t) => {
    const slabs = kerfSlabs(b, t);
    const gaps = slabs.slice(1).map((s, i): [number, number] => [slabs[i]![1], s[0]]);
    return { sh: shoulderPlane(b, t)!, sides: tenonHalfSpaces(b, t), bottom: gaps.length > 0 ? kerfBottomPlane(b, t) : null, gaps, strip: haunchHalfSpaces(b, t) };
  });
  const g = (q: Plane, p: readonly number[]) => q.n[0] * p[0]! + q.n[1] * p[1]! + q.n[2] * p[2]! + q.d;
  const inKerf = (bottom: Plane | null, gaps: readonly [number, number][], p: readonly number[]) =>
    bottom !== null && g(bottom, p) < -EPS && gaps.some(([lo, hi]) => p[1]! > lo + EPS && p[1]! < hi - EPS);
  // A haunch's strip is wood (closed): a point inside it is not the shoulder's waste.
  return (p) => tests.some(({ sh, sides, bottom, gaps, strip }) => g(sh, p) < -EPS && (sides.some((q) => g(q, p) < -EPS) || inKerf(bottom, gaps, p))
    && !(strip !== null && strip.every((q) => g(q, p) >= -EPS)));
}

/**
 * A built rect tenon's corners (controller ruling, Task 4 fix 1), board-local: its section's four corners on the shoulder plane
 * and on the tip (every length line runs `length` from shoulder to tip, spec §3.2), then the stock section's four corners on the
 * shoulder (the shoulder face's outer corners). Every one is a vertex of the drawn bodies.
 */
export function rectTenonCorners(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): V3[] {
  const sh = shoulderPlane(b, t);
  if (!sh) return [];
  const x = (y: number, z: number) => -(sh.n[1] * y + sh.n[2] * z + sh.d) / sh.n[0];
  const s = sectionOf(b, t);
  const k = t.end === 'max' ? t.length : -t.length;
  const sec: [number, number][] = [[s.width[0], s.thickness[0]], [s.width[1], s.thickness[0]], [s.width[1], s.thickness[1]], [s.width[0], s.thickness[1]]];
  const by = t.flare === undefined ? 0 : t.flare * t.length;   // a tail's corners at the shoulder are its neck's
  const neck = by === 0 ? sec : sec.map(([y, z], i): [number, number] => [y, i < 2 ? z + by : z - by]);
  const stock: [number, number][] = [[0, 0], [b.width, 0], [b.width, b.thickness], [0, b.thickness]];
  return [
    ...neck.map(([y, z]): V3 => [x(y, z), y, z]),
    ...sec.map(([y, z]): V3 => [x(y, z) + k, y, z]),
    ...stock.map(([y, z]): V3 => [x(y, z), y, z]),
  ];
}

/**
 * A haunched tenon's strip corners (fu 762), board-local: the strip's four section corners (its width span from the tenon's width
 * face on `haunchFrom`'s side out to `haunchInset` from the part's face, by the tenon's thickness span) on the shoulder plane,
 * then on the haunch's end (the shoulder moved `haunchLength` toward the tip) — the eight vertices of `haunchHalfSpaces`' box.
 * The shoulder's width-face pair coincide with `rectTenonCorners`' section corners (a snap list dedupes). `[]` without a haunch
 * or on an end with no tip.
 */
export function haunchCorners(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): V3[] {
  if (!hasHaunch(t) || t.haunchInset === undefined || t.haunchLength === undefined) return [];
  const sh = shoulderPlane(b, t);
  if (!sh) return [];
  const x = (y: number, z: number) => -(sh.n[1] * y + sh.n[2] * z + sh.d) / sh.n[0];
  const s = sectionOf(b, t);
  const ys = t.haunchFrom === 'min' ? [t.haunchInset, s.width[0]] : [s.width[1], b.width - t.haunchInset];
  const k = t.end === 'max' ? t.haunchLength : -t.haunchLength;
  const sec: [number, number][] = [[ys[0]!, s.thickness[0]], [ys[1]!, s.thickness[0]], [ys[1]!, s.thickness[1]], [ys[0]!, s.thickness[1]]];
  return [...sec.map(([y, z]): V3 => [x(y, z), y, z]), ...sec.map(([y, z]): V3 => [x(y, z) + k, y, z])];
}

/** The four corners of the part's section, then its centre (the axis): where `length` judges the shoulders (spec §3.4,
 *  as `deepestCorner`; a plane's length coordinate is affine over the section, so its extremes are at corners). */
const judged = (b: Pick<Board, 'width' | 'thickness'>): [number, number][] =>
  [[0, 0], [b.width, 0], [0, b.thickness], [b.width, b.thickness], [b.width / 2, b.thickness / 2]];

/** Where an end's wood stops along the length at each judged point: the tip plane's length coordinate there; on an end with
 *  no tip, CONSERVATIVELY the innermost reach of that end's angle cuts' touched boxes, everywhere. */
function tipXs(b: Pick<Board, Dimension | 'angleCuts'>, end: RectTenon['end']): number[] {
  const tip = tipPlane(b, end);
  const pts = judged(b);
  if (tip) return pts.map(([y, z]) => -(tip.n[1] * y + tip.n[2] * z + tip.d) / tip.n[0]);
  let x = end === 'max' ? b.length : 0;
  for (const c of b.angleCuts) {
    if (c.face !== 'length' || c.from !== end || angleCutRemovesNothing(b, c)) continue;
    const r = touchedRegion(b, c);
    if (r) x = end === 'max' ? Math.min(x, r.length[0]) : Math.max(x, r.length[1]);
  }
  return pts.map(() => x);
}

/** The shoulder's length coordinate at each judged point: the tip's, `length` inward. */
function shoulderXs(b: Pick<Board, Dimension | 'angleCuts'>, t: Pick<RectTenon, 'end' | 'length'>): number[] {
  return tipXs(b, t.end).map((x) => (t.end === 'max' ? x - t.length : x + t.length));
}

/** The two boxes overlap with positive extent on every dimension (round tenons' `meets`). */
const meets = (a: Region, z: Region) => DIMENSION_ORDER.every((d) => Math.min(a[d][1], z[d][1]) - Math.max(a[d][0], z[d][0]) > EPS);

/** Whether tenon `t`'s width shoulders may be ZERO, as a tail's may: a plain tongue, flush with the part's edge where it fills a groove right to the end (stub frames spec, fu 1226 (b)).
 *  Never one with wedges, a haunch, a pin, round ends or a mitered end: each is laid out on wood beside it. */
const mayBeFlush = (t: RectTenon, endCut: ReturnType<typeof endCutOf>): boolean =>
  t.wedges === undefined && !hasHaunch(t) && !hasTenonPin(t) && t.ends !== 'round' && endCut === null;

export type RectTenonFault = 'size' | 'end' | 'length' | 'wedges' | 'wedge-fat' | 'haunch' | 'round-haunch' | 'flare' | 'clear';

/**
 * THE rectangular tenon fault decider (apron tenons spec §3.4), CONSERVATIVE, in order:
 * - `size`: a size, the length or an inset not positive (or not finite), or the section not strictly inside the end section
 *   (`inset + size < dimension`, by more than 1e-9, on each axis): a zero shoulder on EITHER side faults (the controller's
 *   ruling, symmetric under a side-flag flip); a TAIL's WIDTH insets alone may be 0 (sliding dovetails spec S3: a shelf's tail runs
 *   its full width), and a PLAIN tenon's (`mayBeFlush`, stub frames spec ST0, fu 1226 (b)); their thickness shoulders as strict as any;
 * - `end`: the end is not square and not ONE end miter (`endCutOf`'s `'other'`), or it also carries a round tenon, a dovetail
 *   or a box joint;
 * - `length`: at a section corner or the axis, the shoulder reaches the other end's shoulder (or, with none, the other end's
 *   wood), or lies outside the part;
 * - `wedges` (through-tenons spec §7.1): the wedge fields not all present, a count not 1-3, a depth or kerf not finite and
 *   positive, `wedgeDepth` at or past `length` (the planes are parallel, so exact on every length line), or a slab between
 *   kerfs or at the edges not strictly positive;
 * - `wedge-fat` (fu 1053, schema 56 spec W3): a typed `wedgeFat` not finite or not thicker than `wedgeKerf` (a wedge that thin
 *   cannot spread its kerf); judged only on kerfs that fit (never beside `wedges`);
 * - `haunch` (through-tenons spec §4.3, §7.1): the haunch group partial or malformed, `haunchLength` at or past `length`, the
 *   haunch no wider than zero (the tenon's shoulder on that side, less `haunchInset`), or a corner of the haunch's end outside
 *   the stock (an end miter steep enough);
 * - `flare` (sliding dovetails spec S3): a slope not in (0, 1], a neck not positive, or a tail with wedges, a haunch, round ends, a pin or
 *   a mitered end;
 * - `clear`: any other feature meets the tenon's zone — the slab from the shoulder's deepest corner to the end, over the full
 *   section: cuts (but the part's own grooves that end in the tenon's waste, `withoutOwnGrooves`, fu 759), angle cuts, holes, curves, profiles, bands and mortises (`featuresMeeting`, round tenons' own boxes), and
 *   any round tenon's, dovetail's or box joint's zone.
 * `t` is judged on `b` (stored there or not; the OTHER end's stored tenon is read from `b`).
 */
export function rectTenonFaults(b: Board, t: RectTenon): RectTenonFault[] {
  const out: RectTenonFault[] = [];
  const pos = (v: number) => Number.isFinite(v) && v > 0;
  const tail = isTail(t);
  const endCut = endCutOf(b, t.end);
  const widthOk = tail || mayBeFlush(t, endCut)
    ? Number.isFinite(t.widthInset) && t.widthInset >= 0 && t.widthInset + t.width <= b.width + EPS
    : pos(t.widthInset) && t.widthInset + t.width < b.width - EPS;
  if (![t.length, t.width, t.thickness, t.thicknessInset].every(pos) || !widthOk || t.thicknessInset + t.thickness >= b.thickness - EPS) out.push('size');

  const here = (z: JointZone) => z.dim === 'length' && z.end === t.end;
  const dovetails = dovetailJointZones(b);
  const fingers = fingerJointZones(b);
  if (endCut === 'other' || tenonAt(b, t.end) || dovetails.some(here) || fingers.some(here)) out.push('end');

  const mine = shoulderXs(b, t);
  const o = rectTenonAt(b, other(t.end));
  const far = o ? shoulderXs(b, o) : tipXs(b, other(t.end));
  const crosses = mine.some((x, i) => !Number.isFinite(x) || (t.end === 'max'
    ? x <= far[i]! + EPS || x >= b.length - EPS
    : x >= far[i]! - EPS || x <= EPS));
  if (crosses) out.push('length');

  if (wedgesFault(b, t)) out.push('wedges');
  else if (t.wedgeFat !== undefined && t.wedgeKerf !== undefined && !(Number.isFinite(t.wedgeFat) && t.wedgeFat > t.wedgeKerf)) out.push('wedge-fat');

  if (haunchFault(b, t)) out.push('haunch');

  // Round ends (fu 926, spec §5): never with a haunch (its mortise step can't be round, inv 67).
  if (t.ends === 'round' && (t.haunchFrom !== undefined || t.haunchInset !== undefined || t.haunchLength !== undefined)) out.push('round-haunch');

  if (tail && (!(pos(t.flare!) && t.flare! <= 1 && neckOf(t) > EPS) || t.wedges !== undefined || hasHaunch(t) || t.ends === 'round'
    || hasTenonPin(t) || (endCut !== null && endCut !== 'other'))) out.push('flare');

  if (clearHits(b, t).length > 0) out.push('clear');
  return out;
}

/** The `wedges` fault (spec §7.1). A tenon with none of the three fields has none. */
function wedgesFault(b: Pick<Board, 'width' | 'thickness'>, t: RectTenon): boolean {
  if (t.wedges === undefined && t.wedgeDepth === undefined && t.wedgeKerf === undefined) return false;
  const { wedges: n, wedgeDepth: d, wedgeKerf: k } = t;
  if (n !== 1 && n !== 2 && n !== 3) return true;
  if (d === undefined || k === undefined || !Number.isFinite(d) || !Number.isFinite(k) || d <= 0 || k <= 0) return true;
  if (d >= t.length) return true;
  // fu 1053 (W3): a typed fat end at or below the kerf cannot spread it.
  return kerfSlabs(b, t).some(([lo, hi]) => !(hi - lo > EPS));
}

/** The `haunch` fault (spec §7.1). A tenon with none of the three fields has none. */
function haunchFault(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): boolean {
  if (t.haunchFrom === undefined && t.haunchInset === undefined && t.haunchLength === undefined) return false;
  const { haunchFrom: from, haunchInset: inset, haunchLength: len } = t;
  if ((from !== 'min' && from !== 'max') || inset === undefined || len === undefined) return true;
  if (!Number.isFinite(inset) || inset < 0 || !Number.isFinite(len) || len <= 0) return true;
  if (len >= t.length) return true;
  const w = sectionOf(b, t).width;
  if ((from === 'min' ? w[0] : b.width - w[1]) - inset <= EPS) return true;
  const planes = haunchHalfSpaces(b, t);
  if (!planes) return false; // no tip: the `end` fault speaks
  // The haunch's end plane (index 1) at the strip's four corners: each must lie inside the stock along the length.
  const e = planes[1]!;
  const ys = from === 'min' ? [inset, w[0]] : [w[1], b.width - inset];
  const ts = sectionOf(b, t).thickness;
  return ys.some((y) => ts.some((z) => {
    const x = -(e.n[1] * y + e.n[2] * z + e.d) / e.n[0];
    return !Number.isFinite(x) || x < -EPS || x > b.length + EPS;
  }));
}

/**
 * A haunched tenon's strip (spec §4.3, §7.2) as six half-spaces, `n·x + d ≥ 0` inside, in this order: the shoulder (the end's
 * side), the haunch's end (the shoulder moved `haunchLength` toward the tip, parallel to it), the tenon's width face on
 * `haunchFrom`'s side, the outer face (`haunchInset` in from the part's face on that side), the tenon's two thickness faces.
 * Null without a haunch or on an end with no tip. The strip is the stock beside the tenon, so it is cut from the end's side
 * body (already clipped by any end miter); the kerfs never reach it.
 */
export function haunchHalfSpaces(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): Plane[] | null {
  if (!hasHaunch(t) || t.haunchInset === undefined || t.haunchLength === undefined) return null;
  const sh = shoulderPlane(b, t);
  if (!sh) return null;
  const s = sectionOf(b, t);
  const [w0, w1] = s.width;
  const side: Plane[] = t.haunchFrom === 'min'
    ? [{ n: [0, -1, 0], d: w0 }, { n: [0, 1, 0], d: -t.haunchInset }]
    : [{ n: [0, 1, 0], d: -w1 }, { n: [0, -1, 0], d: b.width - t.haunchInset }];
  const th = rectSectionPlanes(b, t);
  return [
    { n: [-sh.n[0], -sh.n[1], -sh.n[2]], d: -sh.d },
    { n: sh.n, d: sh.d + Math.abs(sh.n[0]) * t.haunchLength },
    ...side, th[2]!, th[3]!,
  ];
}

/**
 * A wedged tenon's slabs (spec §4.2), board-local across the width: the wood between kerfs and at the section's edges, in
 * order, `n + 1` of them. Kerf k (1..n) is centred at `t.width · k/(n+1)` from the tenon's min width face and is `wedgeKerf`
 * wide. `[]` for a tenon without kerfs.
 */
export function kerfSlabs(b: Pick<Board, 'width' | 'thickness'>, t: RectTenon): [number, number][] {
  const n = t.wedges;
  if (n === undefined || t.wedgeKerf === undefined) return [];
  const [w0, w1] = sectionOf(b, t).width;
  const edges: number[] = [w0];
  for (let k = 1; k <= n; k += 1) {
    const c = w0 + t.width * k / (n + 1);
    edges.push(c - t.wedgeKerf / 2, c + t.wedgeKerf / 2);
  }
  edges.push(w1);
  return Array.from({ length: n + 1 }, (_, i): [number, number] => [edges[2 * i]!, edges[2 * i + 1]!]);
}

/** The kerf bottom (spec §4.2): the tip plane moved `wedgeDepth` back, wood (the root side) on `n·x + d ≥ 0`. Null for a tenon
 *  without kerfs or an end with no tip. */
export function kerfBottomPlane(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): Plane | null {
  if (t.wedgeDepth === undefined) return null;
  const tip = tipPlane(b, t.end);
  return tip && { n: tip.n, d: tip.d - Math.abs(tip.n[0]) * t.wedgeDepth };
}

/** The ONE `clear` zone (spec §3.4): the slab from the shoulder's deepest corner to the end, over the full section. Exported for
 *  the slot deciders' `slotMeets` (code review R10: it judged a rect tenon by the round tenon's shorter zone). */
export function clearZone(b: Board, t: RectTenon): Region {
  const finite = shoulderXs(b, t).filter(Number.isFinite);
  return {
    length: t.end === 'max' ? [Math.max(0, Math.min(b.length, ...finite)), b.length] : [0, Math.min(b.length, Math.max(0, ...finite))],
    width: [0, b.width],
    thickness: [0, b.thickness],
  };
}

/**
 * The part without the grooves that end in the tenon's waste (panel grooves spec G5, fu 759): a rectangular cut along the length, no undercut, in a
 * broad face or an edge, that runs out through the tenon's end and whose section misses the tenon's and its haunch's (touching allowed). The shoulder
 * cuts it off, so the tenon is whole. Every other cut stays, and is judged. The SAME part when there is none; never for a sliding dovetail's tail.
 */
function withoutOwnGrooves(b: Board, t: RectTenon): Board {
  if (b.cuts.length === 0 || isTail(t)) return b;
  const s = sectionOf(b, t);
  const strips: Pick<Region, 'width' | 'thickness'>[] = [s];
  if (hasHaunch(t) && t.haunchInset !== undefined) {
    strips.push({ width: t.haunchFrom === 'min' ? [t.haunchInset, s.width[0]] : [s.width[1], b.width - t.haunchInset], thickness: s.thickness });
  }
  const over = (p: readonly [number, number], q: readonly [number, number]) => Math.min(p[1], q[1]) - Math.max(p[0], q[0]) > EPS;
  const cuts = b.cuts.filter((c) => {
    if (c.across !== 'length' || c.undercut !== undefined) return true;
    const r = reachedRegion(b, c);
    if (t.end === 'max' ? r.length[1] < b.length - EPS : r.length[0] > EPS) return true;
    return strips.some((x) => over(r.width, x.width) && over(r.thickness, x.thickness));
  });
  return cuts.length === b.cuts.length ? b : { ...b, cuts };
}

function clearHits(b: Board, t: RectTenon): string[] {
  const zone = clearZone(b, t);
  const hits: string[] = featuresMeeting(withoutOwnGrooves(b, t), zone, t.end, endCutOf(b, t.end));
  const joint = (key: string, rs: readonly Region[]) => { if (rs.some((r) => meets(r, zone))) hits.push(key); };
  joint('tenon', tenonsOf(b).map((r) => tenonZone(b, r)));
  joint('dovetail', dovetailJointZones(b).map((z) => z.region));
  joint('box', fingerJointZones(b).map((z) => z.region));
  return hits;
}

/** What `clear` met, as keys: each `TenonFeature` plus `'tenon' | 'dovetail' | 'box'` for the joint zones. Empty iff `clear`
 *  is not in `rectTenonFaults(b, t)` (one zone, one reader). */
export function rectTenonClearHits(b: Board, t: RectTenon): string[] {
  return clearHits(b, t);
}

/** The signed offset of the section's centre from the stock's centre along a dimension, positive toward the `max` face. */
export function tenonOffset(size: number, from: CutFrom, inset: number, dim: number): number {
  return from === 'min' ? inset + size / 2 - dim / 2 : dim / 2 - inset - size / 2;
}

/** `tenonOffset`'s inverse: the flag names the side whose shoulder shrinks (`min` for offset <= 0), so the barefaced limit is `inset -> 0`. */
export function tenonPlace(size: number, offset: number, dim: number): { from: CutFrom; inset: number } {
  const inset = (dim - size) / 2 - Math.abs(offset);
  return { from: offset <= 0 ? 'min' : 'max', inset: Math.abs(inset) <= EPS ? 0 : inset }; // flush is 0: the loader drops a negative inset
}

const faultKey = (kind: RectTenonFault, hit?: string) => (hit ? `${kind}|${hit}` : kind);

/** The fault kind of a key `addedRectTenonFaults` returns (`faultKey`'s inverse on the kind: `size`, or `clear|<hit>`). */
export function faultOfKey(key: string): RectTenonFault {
  return key.split('|')[0] as RectTenonFault;
}

function tenonFaultKeys(b: Board, t: RectTenon): string[] {
  return rectTenonFaults(b, t).flatMap((k) => (k === 'clear' ? clearHits(b, t).map((h) => faultKey('clear', h)) : [k]));
}

/** The fault keys `after`'s tenon at `end` has that `before`'s did not (the edit rule: refused only when it ADDS one). A
 *  tenon absent after has none; one absent before added them all. */
export function addedRectTenonFaults(before: Board, after: Board, end: RectTenon['end']): string[] {
  const t = rectTenonAt(after, end);
  if (!t) return [];
  const old = rectTenonAt(before, end);
  const had = new Set(old ? tenonFaultKeys(before, old) : []);
  return tenonFaultKeys(after, t).filter((k) => !had.has(k));
}

/*
 * ---- The drawbore pin's bore (drawbore pins spec D1, D4, D5; fu 711) ----
 */

/** Whether a tenon carries a drawbore pin (schema 57; the group is both-or-none, so one key tells). */
export function hasTenonPin(t: Pick<RectTenon, 'pinDiameter'>): boolean {
  return t.pinDiameter !== undefined;
}

/** The shoulder's coordinate along the length, measured TOWARD the tip (`+x` at the max end, `−x` at the min end), at width `y`
 *  and thickness `z`; null on an end with no tip. */
function shoulderU(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): ((y: number, z: number) => number) | null {
  const sh = shoulderPlane(b, t);
  if (!sh) return null;
  const k = t.end === 'max' ? 1 : -1;
  return (y, z) => k * (-(sh.n[1] * y + sh.n[2] * z + sh.d) / sh.n[0]);
}

/** The pin's centre across the width, board-local (D11): the width's centre moved `off` (the bore's own offset; absent, the pin's
 *  `pinOffset`, absent = 0) AWAY from the `widthFrom` side, so a mirror's `widthFrom` flip keeps the bore in place. */
function pinY(b: Pick<Board, 'width' | 'thickness'>, t: RectTenon, off = t.pinOffset ?? 0): number {
  const s = sectionOf(b, t);
  return (s.width[0] + s.width[1]) / 2 + (t.widthFrom === 'min' ? 1 : -1) * off;
}

/** One bore of a pinned tenon at offset `off` and `along` from the shoulder (index `index`): `tenonPinHoles`' and `tenonPinAxis`'
 *  ONE body. */
function tenonBore(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon, off: number, along: number, index: number): Hole | null {
  if (t.pinDiameter === undefined || t.pinAt === undefined) return null;
  const u = shoulderU(b, t);
  if (!u) return null;
  const s = sectionOf(b, t);
  const y = pinY(b, t, off);
  const k = t.end === 'max' ? 1 : -1;
  const x = k * (u(y, (s.thickness[0] + s.thickness[1]) / 2) + along);
  const depth = s.thickness[1] - s.thickness[0];
  return { row: `pin:${t.id}`, index, axis: 'thickness', dir: 1, centre: [x, y, s.thickness[0]], radius: t.pinDiameter / 2, depth, through: true, bit: [0, 0, 1], reach: depth };
}

/**
 * A pinned tenon's bores as `Hole`s (spec D1, D5; two pins spec T3, fu 1063), board-local, NOT judged (`tenonPinFaults` decides;
 * `pinHoles` draws only a clean pin on a BUILT tenon): each a bore of `pinDiameter` across the tenon's width at its own offset
 * (`pinBores`: `pinOffset`, D11, or a PAIR's `pinOffset ∓ pinSpacing/2`, `pinY`), its centre its own `at` from the shoulder toward
 * the tip (`pinAt`, or a STAGGERED pair's `pinAt ∓ pinStagger/2`, pin stagger spec G3, fu 1064) (the shoulder read at the bore's own width line and the section's thickness centre: on a mitred end the shoulder is
 * parallel to the tip, never square to the bore), square through the tenon's THICKNESS only: its mouth ON the tenon's
 * min-thickness cheek, its exit on the other cheek (`through`, `depth` and `reach` the tenon's thickness), never in the shoulder's
 * waste. Row `pin:<tenon id>`, index 0 (one pin, or a pair's `−` bore) and 1 (a pair's `+` bore): two INSTANCES of one row, never a
 * mate (`pinHoles` is appended after the cam pairing). Empty for an unpinned tenon or an end with no tip.
 */
export function tenonPinHoles(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): Hole[] {
  return pinBores(t).map((p, i) => tenonBore(b, t, p.offset, p.at, i)).filter((h): h is Hole => h !== null);
}

/**
 * The bore on a pinned tenon's pin AXIS (D11; two pins spec T3, T5): one pin's own bore, or the bore a pair is centred on
 * (`pinOffset`, between its two). What the recogniser (`drawbore`) and the offset solvers (`tenonPinOffsetFor`,
 * `mortisePinOffsetFor`) align: a pair is symmetric, so lining up the centres (and the spacings, `drawbore`) lines up both bores
 * whatever each half's own `widthFrom` / `alongFrom` (index 0 of one half may be index 1 of the other). At `pinAt`, a STAGGERED pair's
 * MIDPOINT (pin stagger spec G3, fu 1064): its readers project the axial component out (`pinAcross`, the solvers), and the
 * staggers' agreement is the recogniser's own test (`pinSense`). Null as `tenonPinHoles` is empty.
 */
export function tenonPinAxis(b: Pick<Board, Dimension | 'angleCuts'>, t: RectTenon): Hole | null {
  return tenonBore(b, t, t.pinOffset ?? 0, t.pinAt ?? NaN, 0);
}

export type TenonPinFault = 'leaves-tenon' | 'too-wide' | 'off-centre' | 'crowded';

/**
 * THE tenon pin decider (drawbore pins spec D4, D11; two pins spec T4, fu 1063), NEVER a kind of `rectTenonFaults` (a tenon fault
 * would unbuild the tenon, `builtRectTenons`): the pin is judged on its own and a faulted pin draws no bore. Empty for an unpinned
 * tenon. A PAIR (`pinSpacing`) is judged bore by bore where a bore's place matters, each kind reported once. In order:
 * - `leaves-tenon`: a bore leaves the tenon along its length, at its OWN `at` (`pinBores`: `pinAt`, or a STAGGERED pair's
 *   `pinAt ∓ pinStagger/2`, pin stagger spec G4, fu 1064: the nearer bore against the shoulder, the farther against the tip):
 *   `at − r ≤ 0` (it would cut the shoulder) or `at + r ≥` the tenon's length, less `wedgeDepth` on a wedged tenon (it would meet the kerfs); on a mitred end judged at EACH bore's four
 *   extreme corners (`y = pinY ± r`, both cheeks: the planes are linear, so exact), which on a square end is exactly those two
 *   sums; or a pin number not finite and positive (an offset or a stagger not finite, a spacing not finite and positive), or an end
 *   with no tip;
 * - `too-wide`: `pinDiameter ≥` the tenon's width (a ROUND-edged tenon's flat cheek, `width − thickness`, and any pin when its
 *   thickness is not the shorter side: the bore's mouths would lie on the rounded edges; Claude's call, beyond the spec); a PAIR:
 *   `pinSpacing + pinDiameter ≥` that flat (the pair does not fit even centred);
 * - `off-centre` (D11): not too wide, but `|pinOffset| + r ≥` half that flat width (a PAIR: `|pinOffset| + pinSpacing/2 + r`): a
 *   bore would run out of the tenon's side (or onto a round edge);
 * - `crowded` (two pins spec T4): a PAIR whose `pinSpacing < pinDiameter + MIN_PIN_SKIN`: the two bores meet or leave less than the
 *   skin between them. A pair's own two bores are never `meets` (the tenon decider has no `meets`; the mortise's skips the sibling).
 */
export function tenonPinFaults(b: Board, t: RectTenon): TenonPinFault[] {
  if (!hasTenonPin(t)) return [];
  const out: TenonPinFault[] = [];
  const d = t.pinDiameter as number, a = t.pinAt as number;
  const r = d / 2;
  const sp = t.pinSpacing;
  const u = shoulderU(b, t);
  const numbers = [d, a].every((x) => Number.isFinite(x) && x > 0) && Number.isFinite(t.pinOffset ?? 0)
    && (sp === undefined || (Number.isFinite(sp) && sp > 0)) && Number.isFinite(t.pinStagger ?? 0);
  if (!numbers || !u) out.push('leaves-tenon');
  else {
    const s = sectionOf(b, t);
    const reach = t.length - (t.wedges !== undefined ? (t.wedgeDepth ?? 0) : 0);
    const leaves = pinBores(t).some((p) => {
      const y = pinY(b, t, p.offset);
      const uc = u(y, (s.thickness[0] + s.thickness[1]) / 2) + p.at;
      const us = [y - r, y + r].flatMap((yy) => s.thickness.map((z) => u(yy, z)));
      return uc - r - Math.max(...us) <= EPS || Math.min(...us) + reach - (uc + r) <= EPS;
    });
    if (leaves) out.push('leaves-tenon');
  }
  const flat = t.ends === 'round' ? (t.width > t.thickness ? t.width - t.thickness : 0) : t.width;
  const half = (sp ?? 0) / 2;
  if (!(d + 2 * half < flat - EPS)) out.push('too-wide');
  else if (!(Math.abs(t.pinOffset ?? 0) + half + r < flat / 2 - EPS)) out.push('off-centre');
  if (sp !== undefined && sp < d + MIN_PIN_SKIN - EPS) out.push('crowded');
  return out;
}

const BUILT = new WeakMap<object, readonly RectTenon[]>();

/** The rectangular tenons that BUILD: fault-free (spec §3.2: a faulted tenon builds nothing, the round tenon's rule).
 *  ONE judging basis for every caller: the part's PROFILE VIEW (`profileView`), the stored part's own features without any
 *  joint's view curves — the round tenons' precedent ("a joint is not a feature of itself"). The stored part, its profile
 *  view and its geometry view (`geometryBoard`, via `jointBases`) all map to that one object, so `realBodied` (stored) and
 *  `buildBodies`/`geometryKey`/`drawsAsBox` (the view) judge the same board and share one memo entry. The list is frozen.
 *  A part with no key costs one read. */
export function builtRectTenons(b: Board): readonly RectTenon[] {
  if (!b.rectTenons || b.rectTenons.length === 0) return NONE;
  const basis = profileView(b);
  const hit = BUILT.get(basis);
  if (hit) return hit;
  const out = Object.freeze(rectTenonsOf(basis).filter((t) => rectTenonFaults(basis, t).length === 0));
  BUILT.set(basis, out);
  return out;
}
