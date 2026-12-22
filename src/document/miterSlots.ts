import type { AngleCut, BiscuitSize, Board, CutFrom, Dimension, MiterSlot, Region } from './types';
import { depthAt, endMiterOf, keptHalfSpace, miterFields, miterLongSide, type V3 } from './angleCuts';
import { at, clipSegment, cross, dot, hullOf, len, prismPlanes, SIGNS, unit, type Hull, type Quad } from './hulls';
import { DIMENSION_ORDER } from './geometry';
import { HOLE_EPS, PRISM_EPS, type Plane } from './holes';
import { CURVE_TOLERANCE } from './curves';
import { BLADE_RADIUS, biscuitArcRadius, biscuitSizeRank, isBiscuitSlot } from './biscuitModel';
import { sub } from './vec';

/**
 * Every field of `MiterSlot` that decides "same slot": all but `id` (splined miters spec §3, invariant 40). A TABLE CHECKED
 * AGAINST THE TYPE: a new `MiterSlot` field fails `tsc` here until it is listed.
 */
export const MITER_SLOT_FIELDS = {
  end: true, through: true, stationFrom: true, station: true, long: true, insetFrom: true, inset: true, short: true, depth: true, biscuit: true, material: true,
} as const satisfies Record<Exclude<keyof MiterSlot, 'id'>, true>;

/** A slot's fault kinds, in the decider's order (spec §4). The decider is `miterSlotFaults.ts` `miterSlotFaults`: it reads
 *  mortises, holes and the joint zones, which reach `frames.ts`, which imports this module, so it lives apart (no cycle). */
export type MiterSlotFault = 'size' | 'no-miter' | 'off-face' | 'breaks-out' | 'meets';

/** The keys every slot reads positionally (chunk 1's string, byte for byte); `through`, `biscuit` and `material` are the OPTIONAL keys,
 *  appended by name only when present (`HOLE_FIELDS`' head-key pattern). A through slot reads `undefined` at the three stopped-only
 *  positions, which no stopped slot can. */
const BASE_KEYS = ['end', 'stationFrom', 'station', 'long', 'insetFrom', 'inset', 'short', 'depth'] as const;
const OPTIONAL_KEYS = ['through', 'biscuit', 'material'] as const;
// Every table key is read by one of the two lists: a new field fails `tsc` here until it joins one.
const _covered: Exclude<keyof typeof MITER_SLOT_FIELDS, (typeof BASE_KEYS)[number] | (typeof OPTIONAL_KEYS)[number]> extends never ? true : never = true;
void _covered;

/** The ONE through predicate (through splines spec §3): `through` is stored only as `true`, never `false`. */
export function isThroughSlot(s: Pick<MiterSlot, 'through'>): boolean {
  return s.through === true;
}

/** A STOPPED slot's run along u, the narrowing helper. THROWS on a through slot: every remaining caller reads it only on a slot
 *  already known stopped (behind an `isThroughSlot` guard), so the throw is a type-narrowing backstop, never a path taken. */
export function stoppedRun(s: MiterSlot): { stationFrom: CutFrom; station: number; long: number } {
  if (s.stationFrom === undefined || s.station === undefined || s.long === undefined) throw new Error('stoppedRun: a through miter slot has no stopped run');
  return { stationFrom: s.stationFrom, station: s.station, long: s.long };
}

/** One slot's comparable values as a string, exact: `String()` round-trips a double and `-0` is told apart from 0. A slot without
 *  `through`, `biscuit` or `material` returns exactly chunk 1's string; each present optional key is appended, name then value. */
export function miterSlotValues(s: Omit<MiterSlot, 'id'>): string {
  const text = (v: unknown) => (typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v));
  const base = BASE_KEYS.map((k) => text(s[k])).join('|');
  return OPTIONAL_KEYS.reduce((acc, k) => (s[k] === undefined ? acc : `${acc}|${k}:${text(s[k])}`), base);
}

/** Exact equality on every MITER_SLOT_FIELDS field (stored values, invariant 18). */
export function sameMiterSlot(a: Omit<MiterSlot, 'id'>, b: Omit<MiterSlot, 'id'>): boolean {
  return miterSlotValues(a) === miterSlotValues(b);
}

/** A copy that is not the same object, so no two parts ever hold one slot. */
export function copyMiterSlot(s: MiterSlot): MiterSlot {
  return { ...s };
}

const NONE: readonly MiterSlot[] = [];

/** The part's miter slots in stored order; an absent key reads as none. */
export function miterSlotsOf(b: Pick<Board, 'miterSlots'>): readonly MiterSlot[] {
  return b.miterSlots ?? NONE;
}

export function hasMiterSlots(b: Pick<Board, 'miterSlots'>): boolean {
  return (b.miterSlots?.length ?? 0) > 0;
}

const endRank = (e: CutFrom): number => (e === 'min' ? 0 : 1);

/** One tiebreak field's order: absent first, a side min first, a size by `biscuitSizeRank`, a number ascending, a string (a material
 *  id) by code unit. */
function compareTie(k: keyof typeof MITER_SLOT_FIELDS, x: MiterSlot, y: MiterSlot): number {
  const a = x[k], b = y[k];
  if (a === b) return 0;
  if (a === undefined) return -1;
  if (b === undefined) return 1;
  if (k === 'stationFrom' || k === 'insetFrom') return endRank(a as CutFrom) - endRank(b as CutFrom);
  if (k === 'biscuit') return biscuitSizeRank(a as BiscuitSize) - biscuitSizeRank(b as BiscuitSize);
  return a < b ? -1 : 1;
}
const TIE_KEYS = (Object.keys(MITER_SLOT_FIELDS) as (keyof typeof MITER_SLOT_FIELDS)[]).filter((k) => k !== 'end' && k !== 'station');

/** The ONE canonical order (C13): by `end`, min first, then `station` (a through slot first at its end), then every other field in
 *  the table's order (code review M3: doubled rows put two slots at one end and station, and `agree` compares by index, so a tie
 *  kept by input order made the planned order depend on which part was side 0). Total; a stable sort. A new array. */
function canonical(ss: readonly MiterSlot[]): MiterSlot[] {
  // A through slot sorts first at its end: `-Infinity` for its absent station (two, a double spline (fu 798), then by the tie keys).
  const at = (s: MiterSlot) => (isThroughSlot(s) ? -Infinity : s.station!);
  return [...ss].sort((x, y) => {
    const c = endRank(x.end) - endRank(y.end) || (at(x) === at(y) ? 0 : at(x) < at(y) ? -1 : 1);
    if (c !== 0) return c;
    for (const k of TIE_KEYS) {
      const t = compareTie(k, x, y);
      if (t !== 0) return t;
    }
    return 0;
  });
}

/** The part with these slots, canonical order (C13: by `end`, min first, then `station`, then every other field). An empty list
 *  REMOVES the key (never `[]`, never `undefined`). */
export function withMiterSlots<B extends Pick<Board, 'miterSlots'>>(b: B, ss: readonly MiterSlot[]): B {
  const { miterSlots: _drop, ...rest } = b;
  if (ss.length === 0) return rest as B;
  return { ...rest, miterSlots: canonical(ss) } as B;
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A slot reflected along dimension `d` (splined miters spec §3, inv 44), by ONE flag flip: along `length` the `end`, along
 *  `width` `stationFrom`, along `thickness` `insetFrom`. Every number stays. Its own inverse. */
export function mirrorMiterSlot(s: MiterSlot, d: Dimension): MiterSlot {
  if (d === 'length') return { ...s, end: flip(s.end) };
  // A through slot has no `stationFrom` to flip: along `width` it is unchanged (and gains no key).
  if (d === 'width') return isThroughSlot(s) ? { ...s } : { ...s, stationFrom: flip(s.stationFrom!) };
  return { ...s, insetFrom: flip(s.insetFrom) };
}

/** Slots reflected along `d`, then re-sorted canonically (C13; an `end` flip changes the order); the SAME array when empty. */
export function mirrorMiterSlots(ss: MiterSlot[], d: Dimension): MiterSlot[] {
  return ss.length === 0 ? ss : canonical(ss.map((s) => mirrorMiterSlot(s, d)));
}

/**
 * A part's slots lowered back through ONE mirror along `d` (inv 44, 46; `lowerMortises`' pattern): `mirrorMiterSlots`, its own
 * inverse; a slot equal to the stored one with the same id maps back to THAT object, and when all are reused in the stored
 * (canonical) order, the stored array. A draft with none adds no key.
 */
export function lowerMiterSlots(stored: MiterSlot[] | undefined, draft: Pick<Board, 'miterSlots'>, d: Dimension): { miterSlots?: MiterSlot[] } {
  if (!draft.miterSlots || draft.miterSlots.length === 0) return {};
  const byId = new Map((stored ?? []).map((s) => [s.id, s]));
  const out = mirrorMiterSlots(draft.miterSlots, d).map((s) => {
    const k = byId.get(s.id);
    return k && sameMiterSlot(k, s) ? k : s;
  });
  return { miterSlots: stored && out.length === stored.length && out.every((s, i) => s === stored[i]) ? stored : out };
}

/*
 * ---- The face frame and the prism (splined miters spec §3) ----
 */

type Part = Pick<Board, Dimension | 'angleCuts'>;

/**
 * The end's ONE usable end miter, the slot's face (spec §3): `endMiterOf`'s rule (one end miter `from` that end, no other cut
 * there but a chamfer, whose plane the faults judge: fu 1207), and a single slope (no `across`) with `face 'length'` whose shop numbers read
 * (`miterFields` non-null: not an offset line). Null otherwise: the slot has no face (Task 4's `no-miter`).
 */
export function slotMiter(b: Part, end: CutFrom): AngleCut | null {
  const c = endMiterOf(b, end);
  if (!c) return null;
  if (c.face !== 'length' || c.across || !miterFields(c, b)) return null;
  return c;
}

/** The face as a rectangle, part-local in DIMENSION_ORDER: corner `o`, unit axes `u` (long) and `v` (across), inward `n`; U × V. */
export interface SlotFace { o: V3; u: V3; v: V3; n: V3; U: number; V: number }

const E_T: V3 = [0, 0, 1];

/**
 * The face frame (spec §3) of the end's usable miter, null when it has none (`slotMiter`).
 * - `n` is the kept half-space's normal (`keptHalfSpace`), into the wood.
 * - `u` is square to the thickness axis in the face (e_T × n), signed toward +width (+length should its width component be 0,
 *   which no usable miter has). On a frame miter that is the face's diagonal, on a case miter the width.
 * - `v` is ±(n × u), signed toward +thickness.
 * - `o` is the face's corner at width 0 and thickness 0, the (`min`, `min`) corner, since u and v both point away from it.
 *
 * EXACT orthogonality: a single-slope miter's n has an exact 0 on the dimension it does not slope along. On a frame miter (n's
 * thickness 0) e_T × n is (−n_w, n_l, 0), already as long as n, and is NOT divided by its length (that would leave u·n a rounding
 * off 0); on a case miter (n's width 0) it is (0, n_l, 0), which normalises to exactly ±e_W. v is n × u, never normalised. Each
 * dot product is then a sum of exact zeros and equal-and-opposite products: exactly 0.
 */
export function slotFace(b: Part, end: CutFrom): SlotFace | null {
  const c = slotMiter(b, end);
  if (!c) return null;
  const k = keptHalfSpace(b, c);
  if (!k) return null;
  const n = k.n;
  const u0 = cross(E_T, n);
  // `+ 0` turns a `-0` component into `+0` (`unit`'s convention), so a zero reads as one.
  const signed = (w: V3, s: number): V3 => [s * w[0] + 0, s * w[1] + 0, s * w[2] + 0];
  const ru = n[2] === 0 ? u0 : unit(u0);
  const u = signed(ru, ru[1] < 0 || (ru[1] === 0 && ru[0] < 0) ? -1 : 1);
  const rv = cross(n, u);
  const v = signed(rv, rv[2] < 0 ? -1 : 1);
  // The point on the miter plane at (width w, thickness t): the depth read at that station of `along`.
  const onFace = (w: number, t: number): V3 => {
    const x = c.along === 'width' ? w : t;
    const q = depthAt(c, c.alongFrom === 'min' ? x : b[c.along] - x);
    return [end === 'min' ? q : b.length - q, w, t];
  };
  const o = onFace(0, 0);
  const d = (p: V3): number => len([p[0] - o[0], p[1] - o[1], p[2] - o[2]]);
  return { o, u, v, n, U: d(onFace(b.width, 0)), V: d(onFace(0, b.thickness)) };
}

/** The slot's mouth on the face and its floor `depth` along n (sheared along u onto the width faces for a through slot), corners
 *  in `SIGNS`' order (−u−v, +u−v, +u+v, −u+v). */
export interface SlotPrism { mouth: Quad; floor: Quad }

/**
 * The slot's prism (spec §3): the mouth `[station, station + long] × [inset, inset + short]` in (u, v) from the face's corner on
 * (`stationFrom`, `insetFrom`), so a `max` side is measured from the FAR edge (`U − station − long`, `V − inset − short`); the
 * floor is the mouth moved `depth` along n. Null when the end has no usable miter. Numbers are not judged here (Task 4's faults).
 *
 * A THROUGH slot (through splines spec §4): the mouth is `[0, U] × [b0, b0 + short]`, the same quad (bit for bit) a stopped slot
 * at station 0, long U builds, its −u corners on width 0 and its +u corners on `b.width` (the face's u ends lie on the width
 * faces). Each floor corner is its mouth corner moved `depth` along n and then along u back onto ITS width plane: the shift
 * `−depth · n_W / u_W`, one number for all four corners (a frame miter's u has `u_W > 0`), so the floor stays parallel to the face
 * and the prism is the parallelepiped between the face and the floor, the kerf's two walls and the two width faces. On a case
 * miter `n_W` is exactly 0: no shear, the floor is `mouth + depth·n` exactly.
 */
export function slotPrism(b: Part, s: MiterSlot): SlotPrism | null {
  const f = slotFace(b, s.end);
  if (!f) return null;
  const b0 = s.insetFrom === 'min' ? s.inset : f.V - s.inset - s.short;
  if (isThroughSlot(s)) {
    const mouth = SIGNS.map(([su, sv]) => at(at(f.o, su < 0 ? 0 : f.U, f.u), sv < 0 ? b0 : b0 + s.short, f.v)) as Quad;
    const shear = throughShear(f, s.depth);
    return { mouth, floor: mouth.map((p) => (shear === 0 ? at(p, s.depth, f.n) : at(at(p, s.depth, f.n), shear, f.u))) as Quad };
  }
  const run = stoppedRun(s);
  const a0 = run.stationFrom === 'min' ? run.station : f.U - run.station - run.long;
  const mouth = mouthOn(f, a0, run.long, b0, s.short);
  return { mouth, floor: mouth.map((p) => at(p, s.depth, f.n)) as Quad };
}

/** A stopped mouth on the face frame `f`: `[a0, a0 + long] × [b0, b0 + short]` in (u, v) from `o`, corners in `SIGNS`' order. The
 *  ONE mouth builder of a stopped slot, a miter slot's (`slotPrism`) and a face slot's (`biscuitSlots.ts` `faceSlotPrism`). */
export function mouthOn(f: SlotFace, a0: number, long: number, b0: number, short: number): Quad {
  return SIGNS.map(([su, sv]) => at(at(f.o, su < 0 ? a0 : a0 + long, f.u), sv < 0 ? b0 : b0 + short, f.v)) as Quad;
}

/** A through slot's floor shift along its face's u (spec §4): `−depth · n_W / u_W`, the ONE expression (`slotPrism`'s floor and
 *  `splineOf`'s blank, §5.1, read the same number bit for bit); exactly 0 on a case miter (`n_W` is 0). */
export function throughShear(f: SlotFace, depth: number): number {
  return f.n[1] === 0 ? 0 : -(depth * f.n[1]) / f.u[1];
}

/** The slot's prism as a hull for the separating-axis test (`hulls.ts`), its wall-edge axis the REAL floor's, `floor[0] −
 *  mouth[0]` (through splines spec §4): a through slot's floor is sheared, so n would test a wrong face normal for its u-end
 *  walls and over-report; a stopped slot's is `depth·n`, n's direction, so its verdicts are as before. Null with no usable miter.
 *  A BISCUIT slot's (biscuits spec §3.1, C5) is its JUDGED lens's (`biscuitLens`, `lensHullOf`), so every decider's `meets` sees the
 *  circumscribed arc, never the box; the branch is gated on `biscuit`, so every other slot's hull is byte for byte as before. */
export function slotHull(b: Part, s: MiterSlot): Hull | null {
  if (isBiscuitSlot(s)) {
    const j = biscuitLens(b, s, 'judged');
    return j ? lensHullOf(j) : null;
  }
  const p = slotPrism(b, s);
  return p ? hullOf(p.mouth, p.floor, sub(p.floor[0], p.mouth[0])) : null;
}

/*
 * ---- The biscuit lens (biscuits spec §3.1) ----
 */

/**
 * The angular step of a biscuit slot's arc sampling: `curves.ts`' `arcChords` rule (the chord whose sagitta is `CURVE_TOLERANCE`,
 * `2·acos(1 − tol / r)`) derived at the standard 50 mm blade (`BLADE_RADIUS`). `curves.ts` has no angular constant of its own (it
 * derives the step per arc); this is that derivation. FF (25.4 mm) and H9 (39 mm) slots have smaller radii, and a fixed angular
 * step on a smaller radius has a smaller sagitta, so they are sampled at least as finely and every standard lens stays byte for
 * byte. About 0.143 rad (8.2°): 10 segments for a #10, 12 for a #20.
 */
export const BISCUIT_ARC_STEP = 2 * Math.acos(1 - CURVE_TOLERANCE / BLADE_RADIUS);

/** A biscuit slot's lens, part-local: the segment polygon at `v = inset` (`near`) and at `v = inset + short` (`far`), each from the
 *  chord's −u end through the arc to its +u end; `mouth` is `slotPrism`'s mouth exactly. */
export interface BiscuitLens { near: V3[]; far: V3[]; mouth: Quad }

/**
 * THE ONE reader of a biscuit slot's curved shape (biscuits spec §3.1), part-local; null when `s` has no `biscuit` or no prism
 * (`slotPrism` null: no usable miter). A thin entry point over the ONE lens core, `lensOn` (butt biscuits spec §3: the face slot's
 * entry point, `biscuitSlots.ts` `faceBiscuitLens`, passes `stockFace` instead): the miter's face frame (`slotFace`), the stopped
 * prism's mouth and run, and the slot's depth.
 */
export function biscuitLens(b: Part, s: MiterSlot, kind: 'judged' | 'drawn'): BiscuitLens | null {
  if (!isBiscuitSlot(s)) return null;
  const p = slotPrism(b, s);
  if (!p) return null;
  return lensOn(slotFace(b, s.end)!, p.mouth, stoppedRun(s).long, s.depth, kind);
}

/**
 * THE lens core (biscuits spec §3.1; butt biscuits spec §3, "The lens stays ONE reader"): a biscuit slot's lens on the face frame
 * `f`, from its `mouth` (corners in `SIGNS`' order, `[a0, a0 + long] × [b0, b0 + short]` in (u, v)), its chord `long` and its
 * `depth`. Every reader of the curved shape, a miter slot's (`biscuitLens`) and a face slot's (`faceBiscuitLens`), builds here and
 * nowhere else. Only `f.u` and `f.n` are read (the blade's plane), so a frame of either hand builds the same points.
 * In the plane of the blade (u and n), the chord is the mouth's run at depth 0 and the arc
 * passes through its two ends and the point `depth` deep at its middle: radius `biscuitArcRadius` (derived, never stored), centre
 * on the run's middle line `r − depth` OUTSIDE the face. The arc's half-angle is `atan2(long/2, r − depth)` (past π/2 for a major
 * arc, which `size` faults); its range is sampled in N equal steps, N = ⌈range / BISCUIT_ARC_STEP⌉ rounded UP TO EVEN, so a
 * sample falls on the middle: the drawn lens reaches `depth` exactly there, and the judged lens's two vertices beside it lie on
 * that sample's tangent, the floor's own plane, so it stays inside the slot's box.
 * - `'drawn'`: the chord's ends (the mouth corners, exactly) and the N − 1 interior samples ON the arc: inscribed.
 * - `'judged'`: the chord's ends and the N intersections of consecutive samples' TANGENTS (radius `r / cos(Δ/2)` at the
 *   mid-angle): circumscribed, so it CONTAINS the true lens (CONSERVATIVE, inv 68) and lies within `r·(1/cos(Δ/2) − 1)` of it.
 * Built from the mouth corners along the face's `u` and `n` (inv 44: no stored station is re-read here), so both encodings
 * (a `max` side or a `min` one) build the same points. A slot with no positive `long` or `depth` (faulted `size`) has
 * no arc: its lens is the box's outline (mouth corner, floor corner, floor corner, mouth corner), the floor `depth` along n.
 */
export function lensOn(f: SlotFace, mouth: Quad, long: number, depth: number, kind: 'judged' | 'drawn'): BiscuitLens {
  if (!(long > 0 && depth > 0 && Number.isFinite(long) && Number.isFinite(depth))) {
    const floor = mouth.map((p) => at(p, depth, f.n)) as Quad;
    return { near: [mouth[0], floor[0], floor[1], mouth[1]], far: [mouth[3], floor[3], floor[2], mouth[2]], mouth };
  }
  const r = biscuitArcRadius(long, depth);
  const half = Math.atan2(long / 2, r - depth);
  const n = Math.max(2, 2 * Math.ceil(Math.ceil((2 * half) / BISCUIT_ARC_STEP - 1e-9) / 2));
  const dphi = (2 * half) / n;
  // A point at angle φ (0 at the middle) and distance ρ from the centre, measured from the chord's −u end `A`.
  const point = (A: V3, phi: number, rho: number): V3 => at(at(A, long / 2 + rho * Math.sin(phi), f.u), depth - r + rho * Math.cos(phi), f.n);
  const poly = (A: V3, B: V3): V3[] => {
    const mid: V3[] = [];
    if (kind === 'drawn') for (let i = 1; i < n; i += 1) mid.push(point(A, -half + i * dphi, r));
    else for (let i = 0; i < n; i += 1) mid.push(point(A, -half + (i + 0.5) * dphi, r / Math.cos(dphi / 2)));
    return [A, ...mid, B];
  };
  return { near: poly(mouth[0], mouth[1]), far: poly(mouth[3], mouth[2]), mouth };
}

/**
 * The wood a biscuit slot cuts away (fu 835, hardware weight spec §5), cubic inches: the AREA of its lens's `near` polygon (planar;
 * the chord closes it) × `width`, the slot's kerf (`short`): the near and far polygons are the same outline `short` apart. Pass the
 * DRAWN lens (inv 68: what is cut away reads the drawn lens). Weight's `material: null` fills read it (`splineFills`).
 */
export function lensVolume(lens: BiscuitLens, width: number): number {
  const p = lens.near;
  let n: V3 = [0, 0, 0];
  for (let i = 0; i < p.length; i += 1) {
    const c = cross(p[i]!, p[(i + 1) % p.length]!);
    n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]];
  }
  return (len(n) / 2) * width;
}

/**
 * Where a point on an end's miter face sits as a woodworker measures it (the dowels' ruling, copy review fu 824 D; the biscuits'
 * fu 831 B): THE one home of the long-point reading. `u`, `v` are the point's face coordinates (`slotFace`'s frame, from its
 * corner `o`). On a frame miter (`along` the width) `u` is the face's slope (the diagonal) and `v` the thickness; on a case miter
 * `u` is the width and `v` the slope. `fromLong` is the point's distance along the slope from the miter's LONG POINT
 * (`miterLongSide`'s side of `along`: the angle cut's own flags, flipped with the part's mirror, inv 44, so a mirrored part reads
 * the same number); `across` names the other face axis's stock dimension and `acrossAt` the point's coordinate on it, from that
 * dimension's min side. Null when the end has no usable miter (`slotFace` null).
 */
export function miterFacePoint(b: Part, end: CutFrom, u: number, v: number): { fromLong: number; across: 'width' | 'thickness'; acrossAt: number } | null {
  const c = slotMiter(b, end);
  const f = slotFace(b, end);
  if (!c || !f) return null;
  const frameMiter = c.along === 'width';
  const slope = frameMiter ? u : v;
  const fromLong = miterLongSide(c, b) === 'min' ? slope : (frameMiter ? f.U : f.V) - slope;
  return { fromLong, across: frameMiter ? 'thickness' : 'width', acrossAt: frameMiter ? v : u };
}

/** One printed biscuit-slot setting (copy review fu 831): a distance `d` to the slot's CENTRE, from the miter's long point
 *  (`'long'`) or from a named stock side. */
export interface BiscuitSetting { from: 'long' | { dim: 'width' | 'thickness'; side: CutFrom }; d: number }
/** Where a biscuit slot sits on its miter face (copy review fu 831 A, B): `along` the slot's run (u), `across` it (v); `across` is
 *  null for a slot centred across its face (a woodworker centres the fence unless told otherwise). `amid`: it is centred BETWEEN rows whose
 *  settings are printed (fu 864: the third row), so the words say so; absent otherwise. */
export interface BiscuitPlace { along: BiscuitSetting; across: BiscuitSetting | null; amid?: true }

/**
 * A biscuit slot's place on its miter face as the plate joiner is set (copy review fu 831, items A and B; the user's approval
 * 2026-11-05): every distance is to the slot's CENTRE (the joiner's centre mark and fence sit on the blade's centre line), never its
 * start (`station`) nor its near wall. Along the face's SLOPE it is from the LONG POINT (`miterFacePoint`, the dowels' one reading);
 * the other way from a named stock side:
 * - a frame miter (u the slope): `along` from the long point; `across` (v, the thickness) from the NEARER thickness side (ruling
 *   R16's side), read in both encodings (`insetFrom` min or max) to the same answer;
 * - a case miter (u the width): `along` from the slot's own `stationFrom` side of the width (as the stored slot names it, so a
 *   mirrored part's flipped flag prints the same number); `across` (v, the slope) from the long point.
 * `across` is null when the slot is centred across (its two wall distances equal to 1e-9: the planner centres unrounded). Null for
 * a slot that is not a biscuit slot or whose end has no usable miter. Numbers only; the words are `biscuitText.ts`'.
 */
export function biscuitPlace(b: Part & Pick<Board, 'miterSlots'>, s: MiterSlot): BiscuitPlace | null {
  if (!isBiscuitSlot(s) || isThroughSlot(s)) return null;
  const f = slotFace(b, s.end);
  if (!f) return null;
  const run = stoppedRun(s);
  const a0 = run.stationFrom === 'min' ? run.station : f.U - run.station - run.long;
  const dMin = s.insetFrom === 'max' ? f.V - s.inset - s.short : s.inset;
  const dMax = f.V - s.short - dMin;
  const p = miterFacePoint(b, s.end, a0 + run.long / 2, dMin + s.short / 2)!;
  const centred = Math.abs(dMin - dMax) <= 1e-9;
  const amid = centred && miterSlotsOf(b).some((o) => isBiscuitSlot(o) && !isThroughSlot(o) && o.end === s.end && stoppedRun(o).stationFrom === run.stationFrom
    && Math.abs(stoppedRun(o).station - run.station) <= 1e-9 && Math.abs(2 * o.inset + o.short - f.V) > 1e-9) ? { amid: true as const } : {};
  const long = (d: number): BiscuitSetting => ({ from: 'long', d });
  if (p.across === 'thickness') {
    const across: BiscuitSetting | null = centred ? null
      : dMin < dMax ? { from: { dim: 'thickness', side: 'min' }, d: dMin + s.short / 2 } : { from: { dim: 'thickness', side: 'max' }, d: dMax + s.short / 2 };
    return { along: long(p.fromLong), across, ...amid };
  }
  return { along: { from: { dim: 'width', side: run.stationFrom }, d: run.station + run.long / 2 }, across: centred ? null : long(p.fromLong), ...amid };
}

/** A lens's hull for the separating-axis test: every near and far vertex, and as edges the sweep (`far[0] − near[0]`) and each
 *  side of the near polygon, the chord included. Built by hand (`keyHull`'s precedent, KM-R3): `hullOf` takes quads and would
 *  drop the arc sides' face normals. */
export function lensHullOf(l: BiscuitLens): Hull {
  const k = l.near.length;
  return { verts: [...l.near, ...l.far], edges: [sub(l.far[0]!, l.near[0]!), ...l.near.map((q, i) => sub(l.near[(i + 1) % k]!, q))] };
}

/** A lens's half-spaces (`n·x + d ≥ 0` inside, unit n, oriented by the centroid: `prismPlanes`' convention). Order: each side
 *  wall of the near polygon from its −u end (the arc's sides, then the chord's, the MOUTH plane), then the near and far caps.
 *  Only the mouth plane lies on the stock (the miter face), so only it is pushed OUT by `push` (PRISM_EPS by default; `keyPlanes`'
 *  call): a cap lying on the face to rounding is still opened. The arc's sides and the two caps are interior and exact. */
export function lensPlanesOf(l: BiscuitLens, push = PRISM_EPS): Plane[] {
  const verts = [...l.near, ...l.far];
  const c: V3 = [0, 0, 0];
  for (const q of verts) for (let i = 0; i < 3; i += 1) c[i] += q[i]! / verts.length;
  const sweep = sub(l.far[0]!, l.near[0]!);
  const plane = (n0: V3, on: V3, out: number): Plane => {
    const u = unit(n0);
    const sg = dot(u, c) - dot(u, on) < 0 ? -1 : 1;
    const nn: V3 = [sg * u[0] + 0, sg * u[1] + 0, sg * u[2] + 0];
    return { n: nn, d: -dot(nn, on) + out };
  };
  const k = l.near.length;
  const walls = l.near.map((q, i) => plane(cross(sub(l.near[(i + 1) % k]!, q), sweep), q, i === k - 1 ? push : 0));
  return [...walls, plane(sweep, l.near[0]!, 0), plane(sweep, l.far[0]!, 0)];
}

/** What a section cap cuts out for a DRAWN lens (inv 51): its half-spaces (`lensPlanesOf`, the mouth pushed out by PRISM_EPS) and
 *  its vertices. `slotVoid`'s biscuit branch and `biscuitSlots.ts` `faceSlotVoid` read it. */
export function lensVoidOf(l: BiscuitLens): { planes: Plane[]; verts: V3[] } {
  return { planes: lensPlanesOf(l), verts: [...l.near, ...l.far] };
}

/*
 * ---- Lines and the section prism (splined miters spec §5; invs 16, 47, 51) ----
 */

/** The slot's prism as half-spaces (`n·x + d ≥ 0` inside; `mortisePrism`'s form and order: the four walls, then the mouth's and
 *  the floor's planes, each pushed OUT by PRISM_EPS, so a cap lying on the miter face to rounding is still opened). Null with no
 *  usable miter. What `sectionCaps` subtracts (inv 51), as a mortise's prism. A BISCUIT slot's are its JUDGED lens's (`lensPlanesOf`,
 *  biscuits spec §3.1), gated on `biscuit`: every other slot's planes are byte for byte as before. */
export function slotPlanes(b: Part, s: MiterSlot): Plane[] | null {
  if (isBiscuitSlot(s)) {
    const j = biscuitLens(b, s, 'judged');
    return j ? lensPlanesOf(j) : null;
  }
  const p = slotPrism(b, s);
  return p ? prismPlanes(p.mouth, p.floor) : null;
}

/**
 * What a section cap cuts out for a slot (inv 51; biscuits spec §3.1, C5: everything drawn or cut away reads the DRAWN lens),
 * board-local: its half-spaces and the vertices that bound it (the plane-reaches-it test). A BISCUIT slot's are its DRAWN lens's
 * (`lensVoidOf`, the mouth pushed out by PRISM_EPS as a prism's), never the judged lens `slotPlanes` gives the deciders, and never
 * the box (a major arc, kept faulted, bulges past the chord's ends); every other slot's are `slotPlanes` and its prism's eight
 * corners, byte for byte as before. Null with no usable miter.
 */
export function slotVoid(b: Part, s: MiterSlot): { planes: Plane[]; verts: V3[] } | null {
  if (isBiscuitSlot(s)) {
    const d = biscuitLens(b, s, 'drawn');
    return d ? lensVoidOf(d) : null;
  }
  const p = slotPrism(b, s);
  const planes = p && slotPlanes(b, s);
  return p && planes ? { planes, verts: [...p.mouth, ...p.floor] } : null;
}

/** The stock's convex, board-local: the box's six faces, then every angle cut's kept half-space (`n·x + d ≥ 0` inside). The
 *  planes `mortises.ts`' `stockPlanes` reads through `stockChecks` (whose `geometryBoard` never touches angle cuts). */
export function slotStockPlanes(b: Part): Plane[] {
  const box: Plane[] = [];
  DIMENSION_ORDER.forEach((d, i) => {
    const n0: V3 = [0, 0, 0]; n0[i] = 1;
    const n1: V3 = [0, 0, 0]; n1[i] = -1;
    box.push({ n: n0, d: 0 }, { n: n1, d: b[d] });
  });
  return [...box, ...b.angleCuts.flatMap((c) => { const h = keptHalfSpace(b, c); return h ? [{ n: h.n, d: h.d }] : []; })];
}

/** A slot's drawn lines, board-local. */
export interface SlotLines { mouth: [V3, V3][]; walls: [V3, V3][]; floor: [V3, V3][] }

const NO_LINES: SlotLines = { mouth: [], walls: [], floor: [] };

/**
 * A slot's lines, board-local (spec §5; inv 16: a line sits on a feature that is drawn), `mortiseLines`' visibility rule: its
 * MOUTH outline on the miter face (four edges, a real wood edge), its four WALL edges (mouth corner to floor corner, in
 * `SIGNS`' order) and its FLOOR outline. A clean slot's (`miterSlotInStock`, `miterSlotFaults.ts`: the decider lives there) are
 * its corners' own; a faulted one's are each clipped to the stock (the box and every angle cut's kept side), so a mouth run off
 * the face or a floor through a face draws no line in air; a segment wholly outside draws nothing. No usable miter: no lines.
 * A BISCUIT slot (biscuits spec §5) draws its DRAWN lens instead of the box: `lensLines` (gated on `biscuit`, so every other
 * slot's lines are byte for byte as before).
 */
export function miterSlotLines(b: Part, s: MiterSlot, clean: boolean, regions: readonly Region[] = []): SlotLines {
  const p = slotPrism(b, s);
  if (!p) return NO_LINES;
  const loop = (q: readonly V3[]) => q.map((x, i) => [x, q[(i + 1) % q.length]!] as [V3, V3]);
  const raw: SlotLines = isBiscuitSlot(s) ? lensLines(biscuitLens(b, s, 'drawn')!, loop(p.mouth)) : { mouth: loop(p.mouth), walls: p.mouth.map((x, i) => [x, p.floor[i]!] as [V3, V3]), floor: loop(p.floor) };
  // A THROUGH slot opens into a rectangular cut (through splines spec §4a): a line there is in air (inv 16), so every segment
  // loses the stretch inside each region box, GROWN past the stock faces it reaches (`grownRegion`). A stopped slot never reads
  // `regions` (byte for byte as before).
  const open = isThroughSlot(s) && regions.length > 0 ? regions.map((r) => grownRegion(b, r)) : [];
  const minusRegions = (segs: [V3, V3][]) => (open.length === 0 ? segs : segs.flatMap((seg) => open.reduce<[V3, V3][]>((acc, r) => acc.flatMap(([A, E]) => segmentMinusBox(A, E, r)), [seg])));
  if (clean) return open.length === 0 ? raw : { mouth: minusRegions(raw.mouth), walls: minusRegions(raw.walls), floor: minusRegions(raw.floor) };
  const planes = slotStockPlanes(b);
  const clip = (segs: [V3, V3][]) => minusRegions(segs.flatMap(([A, E]) => { const c = clipSegment(planes, A, E); return c ? [c] : []; }));
  return { mouth: clip(raw.mouth), walls: clip(raw.walls), floor: clip(raw.floor) };
}

/** A DRAWN lens's raw lines (biscuits spec §5, inv 16; a miter slot's and a face slot's alike): the mouth's four edges (`mouth`,
 *  the lens's mouth exactly), as `walls` the arc on each v-wall (the near and far polygons' arc sides, an OPEN chain from one chord
 *  end to the other: the chord is a mouth edge, drawn once), and no `floor` (no line across the curved floor: no facet lines, as a
 *  curve). Clipping a faulted slot to the stock is the caller's (`miterSlotLines`, `faceSlotLines`). */
export function lensLines(l: BiscuitLens, mouth: [V3, V3][]): SlotLines {
  const chain = (q: readonly V3[]) => q.slice(0, -1).map((x, i) => [x, q[i + 1]!] as [V3, V3]);
  return { mouth, walls: [...chain(l.near), ...chain(l.far)], floor: [] };
}

/**
 * A rectangular cut's region GROWN past every stock box face it reaches (final review fix 1, inv 16): a span ending on the stock's
 * own face (within `HOLE_EPS`) runs on to infinity there, so only a region face INTERIOR to the stock bounds it. A region face
 * on the stock's face has air on both sides (a rabbet's outer width face): a line lying on it is in air, never a wood edge.
 * `miterSlotLines` subtracts these, and snapPoints.ts drops a through slot's mouth centre inside one.
 */
export function grownRegion(b: Pick<Board, Dimension>, r: Region): Region {
  const grow = (d: Dimension): [number, number] => [r[d][0] <= HOLE_EPS ? -Infinity : r[d][0], r[d][1] >= b[d] - HOLE_EPS ? Infinity : r[d][1]];
  return { length: grow('length'), width: grow('width'), thickness: grow('thickness') };
}

/** Whether `p` lies in a region's CLOSED box (its boundary included), to `HOLE_EPS`. */
export function inRegionClosed(r: Region, p: readonly number[]): boolean {
  return DIMENSION_ORDER.every((d, i) => p[i]! >= r[d][0] - HOLE_EPS && p[i]! <= r[d][1] + HOLE_EPS);
}

/** A segment minus a box's OPEN interior (a segment lying on the box's boundary stays: it is a wood edge): zero, one or two
 *  segments. Slab clipping on the box shrunk by `HOLE_EPS`. A remaining stretch is dropped when it is shorter than `HOLE_EPS`
 *  or lies wholly within `HOLE_EPS` of the box (its free end in the closed box: a slanted segment's sliver between the shrunk
 *  and the true face, `HOLE_EPS / cos θ` long, final review fix 2). */
function segmentMinusBox(A: V3, E: V3, r: Region): [V3, V3][] {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i += 1) {
    const [lo, hi] = r[DIMENSION_ORDER[i]!];
    const a = A[i]!, d = E[i]! - a;
    if (Math.abs(d) <= 1e-15) {
      if (a <= lo + HOLE_EPS || a >= hi - HOLE_EPS) return [[A, E]];
      continue;
    }
    const ta = (lo + HOLE_EPS - a) / d, tb = (hi - HOLE_EPS - a) / d;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
  }
  if (t1 - t0 <= 1e-12) return [[A, E]];
  const at = (t: number): V3 => (t === 0 ? A : t === 1 ? E : [A[0] + t * (E[0] - A[0]), A[1] + t * (E[1] - A[1]), A[2] + t * (E[2] - A[2])]);
  const len = Math.hypot(E[0] - A[0], E[1] - A[1], E[2] - A[2]);
  const out: [V3, V3][] = [];
  if (t0 * len > HOLE_EPS && !inRegionClosed(r, A)) out.push([A, at(t0)]);
  if ((1 - t1) * len > HOLE_EPS && !inRegionClosed(r, E)) out.push([at(t1), E]);
  return out;
}

/** A part's slots as a cache key's tail, exact, ids included (`miterSlotValues`), or '' for a slot-free part, so a key that
 *  appends it is byte for byte as before there (G5). The caches whose inputs a slot changes but whose keys do not read it
 *  (`sectionCaps`' local caps, BoardMesh's edge and cap memos) append it. */
export function miterSlotSignature(b: Pick<Board, 'miterSlots'>): string {
  if (!hasMiterSlots(b)) return '';
  return `ms:${b.miterSlots!.map((s) => `${JSON.stringify(s.id)}:${miterSlotValues(s)}`).join(';')}`;
}
