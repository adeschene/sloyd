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
  const a = k === 'biscuit' ? Number(x[k]) : x[k];
  const b = k === 'biscuit' ? Number(y[k]) : y[k];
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

/** A part's face slots as a cache key's tail, exact, ids included (`biscuitSlotValues`), or '' for a slot-free part, so a key that
 *  appends it is byte for byte as before there (G5); as `miterSlotSignature`. */
export function biscuitSlotSignature(b: Pick<Board, 'biscuitSlots'>): string {
  if (!hasBiscuitSlots(b)) return '';
  return `bs:${b.biscuitSlots!.map((s) => `${JSON.stringify(s.id)}:${biscuitSlotValues(s)}`).join(';')}`;
}
