import { describe, expect, it } from 'vitest';
import { withMiterSlots } from './miterSlots';
import { withBiscuitSlots } from './biscuitSlots';
import type { BiscuitSlot, MiterSlot } from './types';

/**
 * Code review R5: each slot list's ONE canonical order is total, so it never depends on which part was planned first
 * (M3: doubled rows put two miter slots at one end and station, ordered by input, and `agree` compares by index; M6: the
 * face-slot size comparator read `H9` and `FF` as NaN, so slots tied on everything else kept their input order).
 */
const miter = (o: Partial<MiterSlot>): MiterSlot =>
  ({ id: 'x', end: 'min', stationFrom: 'min', station: 1, long: 2, insetFrom: 'min', inset: 0.2, short: 0.16, depth: 0.5, biscuit: '20', ...o }) as MiterSlot;
const face = (o: Partial<BiscuitSlot>): BiscuitSlot =>
  ({ id: 'x', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 1, long: 2, acrossFrom: 'min', inset: 0.3, short: 0.16, depth: 0.5, biscuit: '20', ...o }) as BiscuitSlot;
const ids = (ss: readonly { id: string }[] | undefined) => (ss ?? []).map((s) => s.id);

describe('the slot lists\' canonical order is total (R5: M3, M6)', () => {
  it('two miter slots at one end and station (doubled rows): the same order whichever comes first', () => {
    const a = miter({ id: 'a', inset: 0.2 });
    const b = miter({ id: 'b', inset: 0.55 });
    expect(ids(withMiterSlots({} as { miterSlots?: MiterSlot[] }, [a, b]).miterSlots)).toEqual(['a', 'b']);
    expect(ids(withMiterSlots({} as { miterSlots?: MiterSlot[] }, [b, a]).miterSlots)).toEqual(['a', 'b']);
  });
  it('miter slots tied but for insetFrom, size or material', () => {
    for (const [x, y] of [[{ insetFrom: 'min' }, { insetFrom: 'max' }], [{ biscuit: '0' }, { biscuit: 'FF' }], [{ biscuit: undefined, material: 'm-s-aaaa' }, { biscuit: undefined, material: 'm-s-bbbb' }]] as const) {
      const a = miter({ id: 'a', ...x });
      const b = miter({ id: 'b', ...y });
      expect(ids(withMiterSlots({} as { miterSlots?: MiterSlot[] }, [b, a]).miterSlots)).toEqual(ids(withMiterSlots({} as { miterSlots?: MiterSlot[] }, [a, b]).miterSlots));
    }
  });
  it('the single-row order is unchanged: end, then station (a through slot first at its end)', () => {
    const order = ids(withMiterSlots({} as { miterSlots?: MiterSlot[] }, [miter({ id: 'c', end: 'max', station: 0.5 }), miter({ id: 'b', station: 3 }), miter({ id: 'a', station: 1 })]).miterSlots);
    expect(order).toEqual(['a', 'b', 'c']);
  });
  it('two face slots tied on everything but an H9 and an FF size: one order', () => {
    const a = face({ id: 'a', biscuit: 'H9' });
    const b = face({ id: 'b', biscuit: 'FF' });
    expect(ids(withBiscuitSlots({} as { biscuitSlots?: BiscuitSlot[] }, [b, a]).biscuitSlots)).toEqual(ids(withBiscuitSlots({} as { biscuitSlots?: BiscuitSlot[] }, [a, b]).biscuitSlots));
  });
  it('the three standard sizes keep their order (#0, #10, #20), H9 and FF after them', () => {
    const order = ids(withBiscuitSlots({} as { biscuitSlots?: BiscuitSlot[] }, ['FF', '20', 'H9', '0', '10'].map((z) => face({ id: z, biscuit: z as BiscuitSlot['biscuit'] }))).biscuitSlots);
    expect(order).toEqual(['0', '10', '20', 'H9', 'FF']);
  });
});
