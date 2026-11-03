import type { Board, CutFrom, Dimension, MiterSlot } from './types';

/**
 * Every field of `MiterSlot` that decides "same slot": all but `id` (splined miters spec §3, invariant 40). A TABLE CHECKED
 * AGAINST THE TYPE: a new `MiterSlot` field fails `tsc` here until it is listed.
 */
export const MITER_SLOT_FIELDS = {
  end: true, stationFrom: true, station: true, long: true, insetFrom: true, inset: true, short: true, depth: true,
} as const satisfies Record<Exclude<keyof MiterSlot, 'id'>, true>;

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
