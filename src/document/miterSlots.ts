import type { Board, CutFrom, MiterSlot } from './types';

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

/** The part with these slots, canonical order (C13: by `end`, min first, then `station`; ties keep their order). An empty list
 *  REMOVES the key (never `[]`, never `undefined`). */
export function withMiterSlots<B extends Pick<Board, 'miterSlots'>>(b: B, ss: readonly MiterSlot[]): B {
  const { miterSlots: _drop, ...rest } = b;
  if (ss.length === 0) return rest as B;
  const sorted = [...ss].sort((x, y) => endRank(x.end) - endRank(y.end) || x.station - y.station);
  return { ...rest, miterSlots: sorted } as B;
}
