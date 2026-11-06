import type { BiscuitSlot, Board, CutFrom, Dimension } from './types';
import { DIMENSION_ORDER, positionAxisOf } from './geometry';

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

/** A copy that is not the same object, so no two parts ever hold one slot. */
export function copyBiscuitSlot(s: BiscuitSlot): BiscuitSlot {
  return { ...s };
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

type Sizes = Pick<Board, Dimension>;

const dimRank = (d: Dimension): number => DIMENSION_ORDER.indexOf(d);
const sideRank = (f: CutFrom): number => (f === 'min' ? 0 : 1);

/** The mouth's centre along `along`, measured from that dimension's MIN side: the canonical order's last key. */
const centreFromMin = (s: BiscuitSlot, b: Sizes): number =>
  (s.alongFrom === 'min' ? s.station + s.long / 2 : b[s.along] - s.station - s.long / 2);

/** The slot with its fields written in the declared order (spec §3), whatever order they came in. */
const ordered = (s: BiscuitSlot): BiscuitSlot => ({
  id: s.id, face: s.face, from: s.from, along: s.along, alongFrom: s.alongFrom, station: s.station, long: s.long,
  acrossFrom: s.acrossFrom, inset: s.inset, short: s.short, depth: s.depth, biscuit: s.biscuit,
});

/**
 * The ONE canonical order (spec §3.1): by `face`, then `from` (min first), then `along` (slots on one face may run along either of
 * its two dimensions, whose centres are not comparable), then the mouth's centre along `along` from the min side. A stable sort,
 * so ties keep their order. A new array of the SAME objects.
 */
function canonical(ss: readonly BiscuitSlot[], b: Sizes): BiscuitSlot[] {
  return [...ss].sort((x, y) => {
    const k = dimRank(x.face) - dimRank(y.face) || sideRank(x.from) - sideRank(y.from) || dimRank(x.along) - dimRank(y.along);
    if (k !== 0) return k;
    const cx = centreFromMin(x, b);
    const cy = centreFromMin(y, b);
    return cx === cy ? 0 : cx < cy ? -1 : 1;
  });
}

/** The part with these slots, canonical order, fields in the declared order. An empty list REMOVES the key (never `[]`, never
 *  `undefined`, G5). The part's sizes order the slots (a mouth's centre measured from a `max` side reads its extent). */
export function withBiscuitSlots<B extends Pick<Board, 'biscuitSlots' | Dimension>>(b: B, ss: readonly BiscuitSlot[]): B {
  const { biscuitSlots: _drop, ...rest } = b;
  if (ss.length === 0) return rest as B;
  return { ...rest, biscuitSlots: canonical(ss.map(ordered), b) } as B;
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A slot reflected along dimension `d` (spec §3.1, inv 44), by ONE flag flip: `from` when `d` is its face's dimension,
 *  `alongFrom` when it is `along`, `acrossFrom` when it is the third. Every number stays. Its own inverse. */
export function mirrorBiscuitSlot(s: BiscuitSlot, d: Dimension): BiscuitSlot {
  if (d === s.face) return { ...s, from: flip(s.from) };
  if (d === s.along) return { ...s, alongFrom: flip(s.alongFrom) };
  return { ...s, acrossFrom: flip(s.acrossFrom) };
}

/** Slots reflected along `d`, then re-sorted canonically against the part's sizes `b` (a flip of `from` or `alongFrom` changes
 *  the order; a mirror keeps the sizes); the SAME array when empty. */
export function mirrorBiscuitSlots(ss: BiscuitSlot[], d: Dimension, b: Sizes): BiscuitSlot[] {
  return ss.length === 0 ? ss : canonical(ss.map((s) => mirrorBiscuitSlot(s, d)), b);
}

/**
 * A part's slots lowered back through ONE mirror along `d` (inv 44, 46; `lowerMiterSlots`' pattern): `mirrorBiscuitSlots`, its own
 * inverse, sorted against the draft's sizes (a mirror keeps them); a slot equal to the stored one with the same id maps back to
 * THAT object, and when all are reused in the stored (canonical) order, the stored array. A draft with none adds no key.
 */
export function lowerBiscuitSlots(stored: BiscuitSlot[] | undefined, draft: Pick<Board, 'biscuitSlots' | Dimension>, d: Dimension): { biscuitSlots?: BiscuitSlot[] } {
  if (!draft.biscuitSlots || draft.biscuitSlots.length === 0) return {};
  const byId = new Map((stored ?? []).map((s) => [s.id, s]));
  const out = mirrorBiscuitSlots(draft.biscuitSlots, d, draft).map((s) => {
    const k = byId.get(s.id);
    return k && sameBiscuitSlot(k, s) ? k : s;
  });
  return { biscuitSlots: stored && out.length === stored.length && out.every((s, i) => s === stored[i]) ? stored : out };
}

/** A part's face slots as a cache key's tail, exact, ids included (`biscuitSlotValues`), or '' for a slot-free part, so a key that
 *  appends it is byte for byte as before there (G5); as `miterSlotSignature`. */
export function biscuitSlotSignature(b: Pick<Board, 'biscuitSlots'>): string {
  if (!hasBiscuitSlots(b)) return '';
  return `bs:${b.biscuitSlots!.map((s) => `${JSON.stringify(s.id)}:${biscuitSlotValues(s)}`).join(';')}`;
}
