import { describe, expect, it } from 'vitest';
import { MITER_SLOT_FIELDS, copyMiterSlot, hasMiterSlots, miterSlotValues, miterSlotsOf, sameMiterSlot, withMiterSlots } from './miterSlots';
import type { Board, MiterSlot } from './types';

const slot: MiterSlot = { id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
const part = { id: 'b1', length: 20 } as unknown as Board;

describe('MiterSlot field table (inv 40)', () => {
  it('lists every field but id', () => {
    expect(Object.keys(MITER_SLOT_FIELDS).sort()).toEqual(['depth', 'end', 'inset', 'insetFrom', 'long', 'short', 'station', 'stationFrom']);
  });
  it('sameMiterSlot tells apart two slots differing only in each field, and ignores the id', () => {
    const other: Record<string, unknown> = { end: 'max', stationFrom: 'max', station: 0.75, long: 3, insetFrom: 'max', inset: 0.5, short: 0.25, depth: 0.5 };
    for (const k of Object.keys(MITER_SLOT_FIELDS)) {
      expect(sameMiterSlot(slot, { ...slot, [k]: other[k] }), k).toBe(false);
      expect(miterSlotValues(slot)).not.toBe(miterSlotValues({ ...slot, [k]: other[k] }));
    }
    const renamed: MiterSlot = { ...slot, id: 'zzz' };
    expect(sameMiterSlot(slot, renamed)).toBe(true);
  });
  it('copies to a new object', () => {
    const c = copyMiterSlot(slot);
    expect(c).toEqual(slot);
    expect(c).not.toBe(slot);
  });
});

describe('miterSlotsOf, hasMiterSlots, withMiterSlots', () => {
  it('reads an absent key as none', () => {
    expect(miterSlotsOf(part)).toEqual([]);
    expect(hasMiterSlots(part)).toBe(false);
  });
  it('an empty list removes the key (never [] or undefined)', () => {
    const had = withMiterSlots(part, [slot]);
    expect(hasMiterSlots(had)).toBe(true);
    const gone = withMiterSlots(had, []);
    expect('miterSlots' in gone).toBe(false);
    expect('miterSlots' in withMiterSlots(part, [])).toBe(false);
  });
  it('sorts by end (min first), then station', () => {
    const a = { ...slot, id: 'a', end: 'max' as const, station: 1 };
    const b = { ...slot, id: 'b', end: 'min' as const, station: 3 };
    const c = { ...slot, id: 'c', end: 'min' as const, station: 2 };
    const d = { ...slot, id: 'd', end: 'max' as const, station: 0.5 };
    expect(miterSlotsOf(withMiterSlots(part, [a, b, c, d])).map((s) => s.id)).toEqual(['c', 'b', 'd', 'a']);
  });
});
