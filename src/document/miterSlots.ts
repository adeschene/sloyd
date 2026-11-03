import type { AngleCut, Board, CutFrom, Dimension, MiterSlot } from './types';
import { depthAt, endCutOf, keptHalfSpace, miterFields, type V3 } from './angleCuts';
import { at, cross, hullOf, len, SIGNS, unit, type Hull, type Quad } from './hulls';

/**
 * Every field of `MiterSlot` that decides "same slot": all but `id` (splined miters spec §3, invariant 40). A TABLE CHECKED
 * AGAINST THE TYPE: a new `MiterSlot` field fails `tsc` here until it is listed.
 */
export const MITER_SLOT_FIELDS = {
  end: true, stationFrom: true, station: true, long: true, insetFrom: true, inset: true, short: true, depth: true,
} as const satisfies Record<Exclude<keyof MiterSlot, 'id'>, true>;

/** A slot's fault kinds, in the decider's order (spec §4). The decider is `miterSlotFaults.ts` `miterSlotFaults`: it reads
 *  mortises, holes and the joint zones, which reach `frames.ts`, which imports this module, so it lives apart (no cycle). */
export type MiterSlotFault = 'size' | 'no-miter' | 'off-face' | 'breaks-out' | 'meets';

const KEYS = Object.keys(MITER_SLOT_FIELDS) as (keyof typeof MITER_SLOT_FIELDS)[];

/** One slot's comparable values as a string, exact: `String()` round-trips a double and `-0` is told apart from 0. */
export function miterSlotValues(s: Omit<MiterSlot, 'id'>): string {
  const text = (v: unknown) => (typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v));
  return KEYS.map((k) => text(s[k])).join('|');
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

/** The ONE canonical order (C13): by `end`, min first, then `station`; a stable sort, so ties keep their order. A new array. */
function canonical(ss: readonly MiterSlot[]): MiterSlot[] {
  return [...ss].sort((x, y) => endRank(x.end) - endRank(y.end) || x.station - y.station);
}

/** The part with these slots, canonical order (C13: by `end`, min first, then `station`; ties keep their order). An empty list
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
  if (d === 'width') return { ...s, stationFrom: flip(s.stationFrom) };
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
 * The end's ONE usable end miter, the slot's face (spec §3): `endCutOf`'s rule (exactly one cut on the end that removes stock,
 * an end miter `from` that end), and a single slope (no `across`) with `face 'length'` whose shop numbers read
 * (`miterFields` non-null: not an offset line). Null otherwise: the slot has no face (Task 4's `no-miter`).
 */
export function slotMiter(b: Part, end: CutFrom): AngleCut | null {
  const c = endCutOf(b, end);
  if (!c || c === 'other') return null;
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

/** The slot's mouth on the face and its floor `depth` along n, corners in `SIGNS`' order (−u−v, +u−v, +u+v, −u+v). */
export interface SlotPrism { mouth: Quad; floor: Quad }

/**
 * The slot's prism (spec §3): the mouth `[station, station + long] × [inset, inset + short]` in (u, v) from the face's corner on
 * (`stationFrom`, `insetFrom`), so a `max` side is measured from the FAR edge (`U − station − long`, `V − inset − short`); the
 * floor is the mouth moved `depth` along n. Null when the end has no usable miter. Numbers are not judged here (Task 4's faults).
 */
export function slotPrism(b: Part, s: MiterSlot): SlotPrism | null {
  const f = slotFace(b, s.end);
  if (!f) return null;
  const a0 = s.stationFrom === 'min' ? s.station : f.U - s.station - s.long;
  const b0 = s.insetFrom === 'min' ? s.inset : f.V - s.inset - s.short;
  const mouth = SIGNS.map(([su, sv]) => at(at(f.o, su < 0 ? a0 : a0 + s.long, f.u), sv < 0 ? b0 : b0 + s.short, f.v)) as Quad;
  return { mouth, floor: mouth.map((p) => at(p, s.depth, f.n)) as Quad };
}

/** The slot's prism as a hull for the separating-axis test (`hulls.ts`), its axis n; null with no usable miter. */
export function slotHull(b: Part, s: MiterSlot): Hull | null {
  const p = slotPrism(b, s);
  const f = p && slotFace(b, s.end);
  return p && f ? hullOf(p.mouth, p.floor, f.n) : null;
}
