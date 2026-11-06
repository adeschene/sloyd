import { describe, expect, it } from 'vitest';
import {
  BISCUIT_SLOT_FIELDS, acrossDim, biscuitSlotSignature, biscuitSlotValues, biscuitSlotsOf, copyBiscuitSlot, hasBiscuitSlots,
  lowerBiscuitSlots, mirrorBiscuitSlot, mirrorBiscuitSlots, sameBiscuitSlot, withBiscuitSlots,
} from './biscuitSlots';
import { mirrorDim, mirrorFeatures } from './frames';
import { chiralPart } from './turnFixtures';
import type { BiscuitSlot, Board, CutFrom, Dimension } from './types';

/**
 * Butt biscuits Task 1 (spec §3, §3.1): the face biscuit slot's field table, copies, canonical form and mirrors. Mirrors are
 * tested on `chiralPart` (a part with a hand), never a symmetric fixture (inv 44).
 */
const DIMS: Dimension[] = ['length', 'width', 'thickness'];
// An END slot (on the length max face), chord along width, measured from width max; across is thickness.
const slot: BiscuitSlot = {
  id: 'f1', face: 'length', from: 'max', along: 'width', alongFrom: 'max', station: 0.75, long: 2.125,
  acrossFrom: 'min', inset: 0.5, short: 0.15625, depth: 0.5, biscuit: '20',
};
const part = (ss: BiscuitSlot[] = [slot]): Board => withBiscuitSlots(chiralPart('flat'), ss);
const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');
const other = (k: keyof typeof BISCUIT_SLOT_FIELDS, s: BiscuitSlot): BiscuitSlot => {
  switch (k) {
    case 'face': return { ...s, face: 'thickness' };
    case 'along': return { ...s, along: 'thickness' };
    case 'biscuit': return { ...s, biscuit: '10' };
    case 'from': case 'alongFrom': case 'acrossFrom': return { ...s, [k]: flip(s[k]) };
    default: return { ...s, [k]: (s[k] as number) + 0.0625 };
  }
};

describe('BISCUIT_SLOT_FIELDS, values, same, copy (inv 40)', () => {
  it('lists every field but id, in the stored order', () => {
    expect(Object.keys(BISCUIT_SLOT_FIELDS)).toEqual(['face', 'from', 'along', 'alongFrom', 'station', 'long', 'acrossFrom', 'inset', 'short', 'depth', 'biscuit']);
  });

  it.each(Object.keys(BISCUIT_SLOT_FIELDS) as (keyof typeof BISCUIT_SLOT_FIELDS)[])('a change to %s alone is a different slot', (k) => {
    const o = other(k, slot);
    expect(sameBiscuitSlot(slot, o)).toBe(false);
    expect(biscuitSlotValues(slot)).not.toBe(biscuitSlotValues(o));
  });

  it('ids are not compared; -0 is told apart from 0', () => {
    expect(sameBiscuitSlot(slot, { ...slot, id: 'other' } as BiscuitSlot)).toBe(true);
    expect(sameBiscuitSlot({ ...slot, station: 0 }, { ...slot, station: -0 })).toBe(false);
  });

  it('copyBiscuitSlot is a deep equal, not the same object', () => {
    const c = copyBiscuitSlot(slot);
    expect(c).toEqual(slot);
    expect(c).not.toBe(slot);
  });

  it('biscuitSlotsOf / hasBiscuitSlots read an absent key as none', () => {
    const bare = chiralPart('flat');
    expect(biscuitSlotsOf(bare)).toEqual([]);
    expect(hasBiscuitSlots(bare)).toBe(false);
    expect(hasBiscuitSlots(part())).toBe(true);
    expect(biscuitSlotsOf(part())).toEqual([slot]);
  });

  it('acrossDim is the third dimension', () => {
    expect(acrossDim({ face: 'length', along: 'width' })).toBe('thickness');
    expect(acrossDim({ face: 'thickness', along: 'length' })).toBe('width');
    expect(acrossDim({ face: 'width', along: 'thickness' })).toBe('length');
  });

  it('biscuitSlotSignature is empty for a slot-free part and changes with any field or id', () => {
    expect(biscuitSlotSignature(chiralPart('flat'))).toBe('');
    const sig = biscuitSlotSignature(part());
    expect(sig).not.toBe('');
    expect(biscuitSlotSignature(part([{ ...slot, depth: 0.375 }]))).not.toBe(sig);
    expect(biscuitSlotSignature(part([{ ...slot, id: 'x' }]))).not.toBe(sig);
  });
});

describe('withBiscuitSlots: the canonical form (spec §3.1)', () => {
  it('an empty list REMOVES the key (never [], never undefined)', () => {
    const b = withBiscuitSlots(part(), []);
    expect('biscuitSlots' in b).toBe(false);
    expect('biscuitSlots' in withBiscuitSlots(chiralPart('flat'), [])).toBe(false);
  });

  it('orders by face, from, along, then the mouth centre along `along` from the min side; stable on ties', () => {
    // chiralPart: 20 × 6 × 1.5. Centres along width from min: a 1.5 (min, 0.5 + 2/2), b 6 − 2 − 1 = 3 (max), c 4.5 (min).
    const base = { ...slot, face: 'thickness' as const, from: 'min' as const, along: 'width' as const, long: 2 };
    const a: BiscuitSlot = { ...base, id: 'a', alongFrom: 'min', station: 0.5 };
    const b: BiscuitSlot = { ...base, id: 'b', alongFrom: 'max', station: 2 };
    const c: BiscuitSlot = { ...base, id: 'c', alongFrom: 'min', station: 3.5 };
    const d: BiscuitSlot = { ...base, id: 'd', along: 'length', alongFrom: 'min', station: 0 };
    const e: BiscuitSlot = { ...base, id: 'e', from: 'max', station: 0 };
    const f: BiscuitSlot = { ...slot, id: 'f' };
    const g: BiscuitSlot = { ...slot, id: 'g', face: 'width', along: 'length' };
    const tie: BiscuitSlot = { ...a, id: 'tie' };
    expect(part([e, c, tie, g, b, f, d, a]).biscuitSlots!.map((s) => s.id)).toEqual(['f', 'g', 'd', 'tie', 'a', 'b', 'c', 'e']);
  });

  it('writes the fields in the declared order whatever order they came in', () => {
    const shuffled = { biscuit: '20', depth: 0.5, short: 0.15625, inset: 0.5, acrossFrom: 'min', long: 2.125, station: 0.75, alongFrom: 'max', along: 'width', from: 'max', face: 'length', id: 'f1' } as BiscuitSlot;
    const [s] = part([shuffled]).biscuitSlots!;
    expect(JSON.stringify(s)).toBe(JSON.stringify(slot));
  });
});

describe('mirrorBiscuitSlot(s) / lowerBiscuitSlots (inv 44, by flag flips)', () => {
  // A slot on each face, each along each in-plane dimension: the flipped flag is the one whose dimension is `d`.
  const cases: BiscuitSlot[] = DIMS.flatMap((face) => DIMS.filter((a) => a !== face).map((along, i) => ({
    ...slot, id: `${face}-${along}`, face, along, from: i ? 'max' : 'min', alongFrom: 'min', acrossFrom: 'max', station: 0.25, long: 1.75, inset: 0.125,
  } as BiscuitSlot)));
  const FLAG = (s: BiscuitSlot, d: Dimension): 'from' | 'alongFrom' | 'acrossFrom' => (s.face === d ? 'from' : s.along === d ? 'alongFrom' : 'acrossFrom');

  it.each(DIMS)('along %s flips exactly one flag (from on the face dim, alongFrom on along, acrossFrom on the third)', (d) => {
    for (const s of cases) {
      const m = mirrorBiscuitSlot(s, d);
      const k = FLAG(s, d);
      expect(m, `${s.id} ${d}`).toEqual({ ...s, [k]: flip(s[k]) });
      expect(m).not.toBe(s);
      expect(mirrorBiscuitSlot(m, d)).toEqual(s);
    }
  });

  it.each(DIMS)('on chiralPart, along %s: mirror then lower returns the stored list exactly (the SAME array)', (d) => {
    const b = part(cases);
    const stored = b.biscuitSlots!;
    const mirrored = mirrorBiscuitSlots(stored, d, b);
    expect(mirrored).not.toEqual(stored);
    const lowered = lowerBiscuitSlots(stored, { ...b, biscuitSlots: mirrored }, d);
    expect(lowered.biscuitSlots).toBe(stored);
  });

  it('a flip along `along` re-sorts mixed alongFrom slots by their centre; lowering restores the stored order', () => {
    const base = { ...slot, face: 'thickness' as const, from: 'min' as const, along: 'width' as const, long: 2 };
    const a: BiscuitSlot = { ...base, id: 'a', alongFrom: 'min', station: 0.5 }; // centre 1.5
    const z: BiscuitSlot = { ...base, id: 'z', alongFrom: 'max', station: 0.75 }; // centre 6 − 0.75 − 1 = 4.25
    const b = part([z, a]);
    const stored = b.biscuitSlots!;
    expect(stored.map((s) => s.id)).toEqual(['a', 'z']);
    const m = mirrorBiscuitSlots(stored, 'width', b);
    // Mirrored: a is alongFrom max (centre 4.5), z alongFrom min (centre 1.75): z first.
    expect(m.map((s) => [s.id, s.alongFrom])).toEqual([['z', 'min'], ['a', 'max']]);
    expect(lowerBiscuitSlots(stored, { ...b, biscuitSlots: m }, 'width').biscuitSlots).toBe(stored);
  });

  it('the SAME array when empty; an edited draft lowers to a fresh slot, an untouched one to its stored object; none adds no key', () => {
    const none: BiscuitSlot[] = [];
    expect(mirrorBiscuitSlots(none, 'length', chiralPart('flat'))).toBe(none);
    const b = part(cases);
    const stored = b.biscuitSlots!;
    const draft = mirrorBiscuitSlots(stored, 'width', b).map((s) => (s.id === 'length-width' ? { ...s, depth: 0.625 } : s));
    const out = lowerBiscuitSlots(stored, { ...b, biscuitSlots: draft }, 'width').biscuitSlots!;
    expect(out).not.toBe(stored);
    for (const s of out) {
      const k = stored.find((x) => x.id === s.id)!;
      if (s.id === 'length-width') expect(s).toEqual({ ...k, depth: 0.625 });
      else expect(s).toBe(k);
    }
    const { biscuitSlots: _b, ...bare } = b;
    expect('biscuitSlots' in lowerBiscuitSlots(stored, bare, 'length')).toBe(false);
    expect('biscuitSlots' in lowerBiscuitSlots(stored, { ...b, biscuitSlots: [] }, 'length')).toBe(false);
  });

  it('mirrorFeatures carries the slots along mirrorDim (flipped, canonical); a slot-free part gains no key', () => {
    const b = part(cases);
    const m = mirrorFeatures(b);
    expect(m.biscuitSlots).toEqual(mirrorBiscuitSlots(b.biscuitSlots!, mirrorDim(b), b));
    expect('biscuitSlots' in mirrorFeatures(chiralPart('flat'))).toBe(false);
  });
});
