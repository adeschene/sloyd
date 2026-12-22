import type { BiscuitSlot, Board, CutFrom, Dimension, Region } from './types';
import { DIMENSION_ORDER, positionAxisOf } from './geometry';
import { biscuitSizeRank } from './biscuitModel';
import type { V3 } from './angleCuts';
import { at, clipSegment, type Hull, type Quad } from './hulls';
import type { Plane } from './holes';
import {
  lensHullOf, lensLines, lensOn, lensPlanesOf, lensVoidOf, mouthOn, slotStockPlanes,
  type BiscuitLens, type SlotFace, type SlotLines, type SlotPrism,
} from './miterSlots';

/*
 * THE face biscuit slot (butt biscuits spec §3, schema 43): a lens-shaped slot on one of a part's six stock faces, hole-like
 * (never in the bodies, inv 48). This module imports only types, geometry, `miterSlots.ts` and leaf helpers, never a `*Faults`
 * module (ruling R-P1: the module graph stays acyclic). No → units edge.
 */

/**
 * Every field of `BiscuitSlot` that decides "same slot": all but `id` (spec §3.1, invariant 40), in the stored order. A TABLE
 * CHECKED AGAINST THE TYPE: a new `BiscuitSlot` field fails `tsc` here until it is listed. `biscuitSlotValues` reads it.
 */
export const BISCUIT_SLOT_FIELDS = {
  face: true, from: true, along: true, alongFrom: true, station: true, long: true, acrossFrom: true, inset: true, short: true, depth: true, biscuit: true,
} as const satisfies Record<Exclude<keyof BiscuitSlot, 'id'>, true>;

const FIELD_KEYS = Object.keys(BISCUIT_SLOT_FIELDS) as (keyof typeof BISCUIT_SLOT_FIELDS)[];

/** One slot's comparable values as a string, exact, in the table's order: `String()` round-trips a double and `-0` is told apart
 *  from 0. The cut list's key and `same…`'s. */
export function biscuitSlotValues(s: Omit<BiscuitSlot, 'id'>): string {
  const text = (v: unknown) => (typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v));
  return FIELD_KEYS.map((k) => text(s[k])).join('|');
}

/** Exact equality on every BISCUIT_SLOT_FIELDS field (stored values, invariant 18). */
export function sameBiscuitSlot(a: Omit<BiscuitSlot, 'id'>, b: Omit<BiscuitSlot, 'id'>): boolean {
  return biscuitSlotValues(a) === biscuitSlotValues(b);
}

/** A copy that is not the same object, so no two parts ever hold one slot; its fields written in the declared order (spec §3). */
export function copyBiscuitSlot(s: BiscuitSlot): BiscuitSlot {
  return {
    id: s.id, face: s.face, from: s.from, along: s.along, alongFrom: s.alongFrom, station: s.station, long: s.long,
    acrossFrom: s.acrossFrom, inset: s.inset, short: s.short, depth: s.depth, biscuit: s.biscuit,
  };
}

const NONE: readonly BiscuitSlot[] = [];

/** The part's face biscuit slots in stored order; an absent key reads as none. */
export function biscuitSlotsOf(b: Pick<Board, 'biscuitSlots'>): readonly BiscuitSlot[] {
  return b.biscuitSlots ?? NONE;
}

export function hasBiscuitSlots(b: Pick<Board, 'biscuitSlots'>): boolean {
  return (b.biscuitSlots?.length ?? 0) > 0;
}

/** The slot's third dimension: neither its face's nor its chord's (`inset` and `acrossFrom` are measured along it). */
export function acrossDim(s: Pick<BiscuitSlot, 'face' | 'along'>): Dimension {
  return positionAxisOf(s.face, s.along);
}

const dimRank = (d: Dimension): number => DIMENSION_ORDER.indexOf(d);
const sideRank = (f: CutFrom): number => (f === 'min' ? 0 : 1);

/** One field's order: a dimension by `DIMENSION_ORDER`, a side min first, a number or a size ascending. */
function compareField(k: keyof typeof BISCUIT_SLOT_FIELDS, x: BiscuitSlot, y: BiscuitSlot): number {
  if (k === 'face' || k === 'along') return dimRank(x[k]) - dimRank(y[k]);
  if (k === 'from' || k === 'alongFrom' || k === 'acrossFrom') return sideRank(x[k]) - sideRank(y[k]);
  const a = k === 'biscuit' ? biscuitSizeRank(x[k]) : x[k];
  const b = k === 'biscuit' ? biscuitSizeRank(y[k]) : y[k];
  return a === b ? 0 : a < b ? -1 : 1;
}

/**
 * The ONE canonical order (spec §3.1, controller ruling on Task 1): SIZE-INDEPENDENT, so a resize never leaves a stored list
 * non-canonical (a load would then reorder it: a write with no edit). By `face`, `from`, `along`, `alongFrom`, `station`, then the
 * remaining fields in the declared order as a tiebreak. A stable sort, so a full tie keeps its order. A new array of the SAME objects.
 */
function canonical(ss: readonly BiscuitSlot[]): BiscuitSlot[] {
  return [...ss].sort((x, y) => {
    for (const k of FIELD_KEYS) {
      const c = compareField(k, x, y);
      if (c !== 0) return c;
    }
    return 0;
  });
}

/** The part with these slots (the SAME objects), canonical order. An empty list REMOVES the key (never `[]`, never `undefined`,
 *  G5). Field order is the constructors' duty (`validateBiscuitSlots`, `copyBiscuitSlot`). */
export function withBiscuitSlots<B extends Pick<Board, 'biscuitSlots'>>(b: B, ss: readonly BiscuitSlot[]): B {
  const { biscuitSlots: _drop, ...rest } = b;
  if (ss.length === 0) return rest as B;
  return { ...rest, biscuitSlots: canonical(ss) } as B;
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A slot reflected along dimension `d` (spec §3.1, inv 44), by ONE flag flip: `from` when `d` is its face's dimension,
 *  `alongFrom` when it is `along`, `acrossFrom` when it is the third. Every number stays. Its own inverse. */
export function mirrorBiscuitSlot(s: BiscuitSlot, d: Dimension): BiscuitSlot {
  if (d === s.face) return { ...s, from: flip(s.from) };
  if (d === s.along) return { ...s, alongFrom: flip(s.alongFrom) };
  return { ...s, acrossFrom: flip(s.acrossFrom) };
}

/** Slots reflected along `d`, then re-sorted canonically (a flip of a sorted flag changes the order); the SAME array when empty. */
export function mirrorBiscuitSlots(ss: BiscuitSlot[], d: Dimension): BiscuitSlot[] {
  return ss.length === 0 ? ss : canonical(ss.map((s) => mirrorBiscuitSlot(s, d)));
}

/**
 * A part's slots lowered back through ONE mirror along `d` (inv 44, 46; `lowerMiterSlots`' pattern): `mirrorBiscuitSlots`, its own
 * inverse; a slot equal to the stored one with the same id maps back to
 * THAT object, and when all are reused in the stored (canonical) order, the stored array. A draft with none adds no key.
 */
export function lowerBiscuitSlots(stored: BiscuitSlot[] | undefined, draft: Pick<Board, 'biscuitSlots'>, d: Dimension): { biscuitSlots?: BiscuitSlot[] } {
  if (!draft.biscuitSlots || draft.biscuitSlots.length === 0) return {};
  const byId = new Map((stored ?? []).map((s) => [s.id, s]));
  const out = mirrorBiscuitSlots(draft.biscuitSlots, d).map((s) => {
    const k = byId.get(s.id);
    return k && sameBiscuitSlot(k, s) ? k : s;
  });
  return { biscuitSlots: stored && out.length === stored.length && out.every((s, i) => s === stored[i]) ? stored : out };
}

/**
 * Face slots re-anchored when a part's end moves (fu 857; `rebaseMortises`' rule, `holeRebase.ts`): `b` grew (or, negative, was
 * trimmed) by `amount` at end `end` of dimension `d`, so a `station` measured from that end along `d` (`along === d`, `alongFrom
 * === end`) or an `inset` measured from it across (`acrossDim === d`, `acrossFrom === end`) shifts by `amount`, and the slot stays
 * where it is in the wood. A slot ON a face of `d` (`face === d`) is measured in that face's plane (neither `along` nor the third
 * dimension is ever `face`), so it is never shifted: on the moved end it moves with the face, which the corner planners' end rule
 * refuses. One addition per number; entries are REPLACED,
 * never mutated (flat twins and Shapes share them), and every other slot is the same object. The SAME array when nothing moves.
 * A rebase never reorders the canonical list (two slots that compare on `station` or `inset` share the side flag that decides
 * the shift), but the caller still writes the result through `withBiscuitSlots`, the one writer (inv 70).
 */
export function rebaseBiscuitSlots(ss: readonly BiscuitSlot[], d: Dimension, end: CutFrom, amount: number): BiscuitSlot[] {
  const out = ss.map((s) => {
    const a = s.along === d && s.alongFrom === end ? amount : 0;
    const q = acrossDim(s) === d && s.acrossFrom === end ? amount : 0;
    if (a === 0 && q === 0) return s;
    return { ...s, station: s.station + a, inset: s.inset + q };
  });
  return out.every((s, i) => s === ss[i]) ? (ss as BiscuitSlot[]) : out;
}

/** Whether the loader would keep a face slot's re-anchored numbers (`validateBiscuitSlots`: `station` and `inset` ≥ 0; the rebase
 *  changes no other number). A slot failing it was cut away by the new end; storing it would drop it silently on the next load. */
export function storableBiscuitSlot(s: Pick<BiscuitSlot, 'station' | 'inset'>): boolean {
  return s.station >= 0 && s.inset >= 0;
}

/** A part's face slots as a cache key's tail, exact, ids included (`biscuitSlotValues`), or '' for a slot-free part, so a key that
 *  appends it is byte for byte as before there (G5); as `miterSlotSignature`. */
export function biscuitSlotSignature(b: Pick<Board, 'biscuitSlots'>): string {
  if (!hasBiscuitSlots(b)) return '';
  return `bs:${b.biscuitSlots!.map((s) => `${JSON.stringify(s.id)}:${biscuitSlotValues(s)}`).join(';')}`;
}

/*
 * ---- The face frame and the lens (butt biscuits spec §3, "The face frame", "The lens stays ONE reader"; biscuits spec §3.1) ----
 */

type Part = Pick<Board, Dimension | 'angleCuts'>;

/** The unit axis of `d`, part-local in DIMENSION_ORDER, times `sign`: literal components, so a zero is +0, never −0. */
function unitOf(d: Dimension, sign: 1 | -1 = 1): V3 {
  const e: V3 = [0, 0, 0];
  e[dimRank(d)] = sign;
  return e;
}

/**
 * THE face frame of a stock face (spec §3), part-local in DIMENSION_ORDER (as `slotFace`; world mapping is the caller's, through
 * the `toWorld` helpers): the face square to `face` on its `from` side, `u` the unit axis of `along`, `v` the unit axis of the
 * third dimension (`positionAxisOf`), `n` inward (+ on a `min` face, − on a `max` face), `o` the face's corner at `along` 0 and
 * third 0, and `U`, `V` the part's extents on `along` and the third. Every component of u, v and n is an exact 0 or ±1, so every
 * frame dot product is exact. The frame may be left-handed (`u × v` is not always n): the lens core reads only u and n, and
 * every plane reader orients by the centroid.
 */
export function stockFace(b: Pick<Board, Dimension>, face: Dimension, from: CutFrom, along: Dimension): SlotFace {
  const t = positionAxisOf(face, along);
  const o: V3 = [0, 0, 0];
  o[dimRank(face)] = from === 'min' ? 0 : b[face];
  return { o, u: unitOf(along), v: unitOf(t), n: unitOf(face, from === 'min' ? 1 : -1), U: b[along], V: b[t] };
}

/** A face slot's frame: `stockFace` of its (face, from, along). */
export function faceSlotFace(b: Pick<Board, Dimension>, s: BiscuitSlot): SlotFace {
  return stockFace(b, s.face, s.from, s.along);
}

/**
 * A face slot's box (spec §3): the mouth `[a0, a0 + long] × [b0, b0 + short]` in (u, v), `a0` the `station` from `alongFrom`'s side
 * (`U − station − long` from a `max` side) and `b0` the `inset` from `acrossFrom`'s (`V − inset − short`), corners in `SIGNS`'
 * order (`mouthOn`, the ONE stopped mouth builder); the floor the mouth moved `depth` along n. Numbers are not judged here.
 */
export function faceSlotPrism(b: Pick<Board, Dimension>, s: BiscuitSlot): SlotPrism {
  const f = faceSlotFace(b, s);
  const a0 = s.alongFrom === 'min' ? s.station : f.U - s.station - s.long;
  const b0 = s.acrossFrom === 'min' ? s.inset : f.V - s.inset - s.short;
  const mouth = mouthOn(f, a0, s.long, b0, s.short);
  return { mouth, floor: mouth.map((p) => at(p, s.depth, f.n)) as Quad };
}

/** A face slot's lens (biscuits spec §3.1): the ONE lens core, `miterSlots.ts` `lensOn`, over `stockFace` and its mouth; `'judged'`
 *  (circumscribed) for every fault test, `'drawn'` (inscribed) for everything drawn or cut away (inv 68). */
export function faceBiscuitLens(b: Pick<Board, Dimension>, s: BiscuitSlot, kind: 'judged' | 'drawn'): BiscuitLens {
  return lensOn(faceSlotFace(b, s), faceSlotPrism(b, s).mouth, s.long, s.depth, kind);
}

/** A face slot's hull for the separating-axis test: its JUDGED lens's (`lensHullOf`), never the box. */
export function faceSlotHull(b: Pick<Board, Dimension>, s: BiscuitSlot): Hull {
  return lensHullOf(faceBiscuitLens(b, s, 'judged'));
}

/** A face slot's half-spaces for the deciders: its JUDGED lens's (`lensPlanesOf`, the mouth plane pushed out by PRISM_EPS). */
export function faceSlotPlanes(b: Pick<Board, Dimension>, s: BiscuitSlot): Plane[] {
  return lensPlanesOf(faceBiscuitLens(b, s, 'judged'));
}

/** What a section cap cuts out for a face slot (inv 51): its DRAWN lens's half-spaces and vertices (`lensVoidOf`). */
export function faceSlotVoid(b: Pick<Board, Dimension>, s: BiscuitSlot): { planes: Plane[]; verts: V3[] } {
  return lensVoidOf(faceBiscuitLens(b, s, 'drawn'));
}

/**
 * A face slot's lines, board-local (inv 16): the DRAWN lens's (`lensLines`: the mouth outline, the arc on each wall, no floor). A
 * clean slot's are its own; a faulted one's are each clipped to the stock (the box and every angle cut's kept side,
 * `slotStockPlanes`), as `miterSlotLines`' rule, so a mouth run off the face draws no line in air. `regions` is the miter reader's
 * argument kept for one call shape: a face slot is never through, so no region box is ever subtracted.
 */
export function faceSlotLines(b: Part, s: BiscuitSlot, clean: boolean, _regions: readonly Region[] = []): SlotLines {
  const m = faceSlotPrism(b, s).mouth;
  const raw = lensLines(faceBiscuitLens(b, s, 'drawn'), m.map((x, i) => [x, m[(i + 1) % m.length]!] as [V3, V3]));
  if (clean) return raw;
  const planes = slotStockPlanes(b);
  const clip = (segs: [V3, V3][]) => segs.flatMap(([A, E]) => { const c = clipSegment(planes, A, E); return c ? [c] : []; });
  return { mouth: clip(raw.mouth), walls: clip(raw.walls), floor: clip(raw.floor) };
}

/** One distance of a face slot's place: to the slot's CENTRE from the `side` of dimension `dim` (butt biscuits spec §8.4). */
export interface FaceSetting { dim: Dimension; side: CutFrom; d: number }
/** Where a face slot sits on its face (spec §8.4, BI-R16's rule, fu 831): `along` its run (from `alongFrom`'s side of `along`, as
 *  stored, so a mirrored part's flipped flag prints the same number); `across` null for a slot centred across the face (the
 *  planner centres unrounded: the two wall distances equal to 1e-9), else from the NEARER side of the third dimension. `amid` as `BiscuitPlace`'s: centred between rows whose settings are printed (fu 864). */
export interface FacePlace { along: FaceSetting; across: FaceSetting | null; amid?: true }

/** A face slot's place, numbers only (the words are `biscuitText.ts`'). Never judges the slot: a faulted one has a place too. */
export function faceSlotPlace(b: Pick<Board, Dimension | 'biscuitSlots'>, s: BiscuitSlot): FacePlace {
  const t = acrossDim(s);
  const V = b[t];
  const dMin = s.acrossFrom === 'max' ? V - s.inset - s.short : s.inset;
  const dMax = V - s.short - dMin;
  const along: FaceSetting = { dim: s.along, side: s.alongFrom, d: s.station + s.long / 2 };
  if (Math.abs(dMin - dMax) <= 1e-9) {
    const amid = biscuitSlotsOf(b).some((o) => o.face === s.face && o.from === s.from && o.along === s.along && o.alongFrom === s.alongFrom
      && Math.abs(o.station - s.station) <= 1e-9 && Math.abs(2 * o.inset + o.short - V) > 1e-9);
    return { along, across: null, ...(amid ? { amid: true as const } : {}) };
  }
  return { along, across: dMin < dMax ? { dim: t, side: 'min', d: dMin + s.short / 2 } : { dim: t, side: 'max', d: dMax + s.short / 2 } };
}

/**
 * A face slot ON end `end` of dimension `dim` (butt biscuits spec §12 C10, narrowed by fu 857; `biscuitText.ts`'s
 * `faceSlotEndRefusal` reads it per jointed end for dovetails and box joints): its mouth is on that end's face (`face === dim &&
 * from === end`), where the joint goes. A slot merely SET OUT from the end (its `station` or `inset` measured from it) is no longer
 * refused here: `resizeEnd` rebases it (`rebaseBiscuitSlots`), so it keeps its world place, and a slot the pins, tails or fingers
 * would cut is caught on the trial parts (`biscuitSlotFaults.ts` `faceSlotJointRefusal`). `dim` is the jointed run (`length`
 * unless the corner is on a width end, which a dovetail's or a finger set's `dim` allows; a lipped front's moving J face too).
 */
export function faceSlotsAtEnd(b: Pick<Board, 'biscuitSlots'>, end: CutFrom, dim: Dimension = 'length'): boolean {
  return biscuitSlotsOf(b).some((s) => s.face === dim && s.from === end);
}
