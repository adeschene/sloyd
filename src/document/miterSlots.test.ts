import { describe, expect, it } from 'vitest';
import { MITER_SLOT_FIELDS, copyMiterSlot, isThroughSlot, stoppedRun, hasMiterSlots, miterSlotValues, miterSlotsOf, sameMiterSlot, withMiterSlots } from './miterSlots';
import type { Board, MiterSlot } from './types';
import { mirrorMiterSlot } from './miterSlots';
import { DIMENSION_ORDER } from './geometry';

const slot: MiterSlot = { id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
const part = { id: 'b1', length: 20 } as unknown as Board;

describe('MiterSlot field table (inv 40)', () => {
  it('lists every field but id', () => {
    expect(Object.keys(MITER_SLOT_FIELDS).sort()).toEqual(['biscuit', 'depth', 'end', 'inset', 'insetFrom', 'long', 'material', 'short', 'station', 'stationFrom', 'through']);
  });
  it('sameMiterSlot tells apart two slots differing only in each field, and ignores the id', () => {
    const other: Record<string, unknown> = { end: 'max', stationFrom: 'max', station: 0.75, long: 3, insetFrom: 'max', inset: 0.5, short: 0.25, depth: 0.5, through: true, biscuit: '10', material: 'walnut' };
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

describe('schema 40: through slots and material in the field table (inv 40)', () => {
  const through: MiterSlot = { id: 't1', end: 'min', through: true, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
  it('a chunk-1 slot reads exactly chunk 1\'s string', () => {
    expect(miterSlotValues(slot)).toBe('min|min|0.5|2|min|0.25|0.125|0.25');
  });
  it('through and material are told apart by name, present keys only', () => {
    expect(miterSlotValues({ ...slot, material: 'oak' })).toBe('min|min|0.5|2|min|0.25|0.125|0.25|material:oak');
    expect(sameMiterSlot(slot, { ...slot, material: 'oak' })).toBe(false);
    expect(sameMiterSlot({ ...slot, material: 'oak' }, { ...slot, material: 'walnut' })).toBe(false);
    expect(sameMiterSlot(through, { ...through, material: 'oak' })).toBe(false);
    expect(miterSlotValues(through)).toBe('min|undefined|undefined|undefined|min|0.25|0.125|0.25|through:true');
    expect(sameMiterSlot(through, slot)).toBe(false);
    const renamed: MiterSlot = { ...through, id: 'other' };
    expect(sameMiterSlot(through, renamed)).toBe(true);
  });
  it('isThroughSlot is the one predicate; stoppedRun throws on a through slot', () => {
    expect(isThroughSlot(through)).toBe(true);
    expect(isThroughSlot(slot)).toBe(false);
    expect(stoppedRun(slot)).toEqual({ stationFrom: 'min', station: 0.5, long: 2 });
    expect(() => stoppedRun(through)).toThrow();
  });
  it('a through slot sorts first at its end', () => {
    const stopped = { ...slot, id: 'a', station: 0 };
    expect(miterSlotsOf(withMiterSlots(part, [stopped, through])).map((s) => s.id)).toEqual(['t1', 'a']);
    expect(miterSlotsOf(withMiterSlots(part, [{ ...through, end: 'max' as const }, { ...stopped, end: 'min' as const }])).map((s) => s.id)).toEqual(['a', 't1']);
  });
  it('copyMiterSlot carries both new keys', () => {
    const c = copyMiterSlot({ ...through, material: 'oak' });
    expect(c).toEqual({ ...through, material: 'oak' });
  });
});

describe('schema 42: biscuit in the field table (inv 40, biscuits spec §3.2)', () => {
  const b10: MiterSlot = { ...slot, biscuit: '10' };
  it('a chunk-1 slot still reads chunk 1\'s string; biscuit is told apart by name', () => {
    expect(miterSlotValues(slot)).toBe('min|min|0.5|2|min|0.25|0.125|0.25');
    expect(miterSlotValues(b10)).toBe('min|min|0.5|2|min|0.25|0.125|0.25|biscuit:10');
    expect(sameMiterSlot(slot, b10)).toBe(false);
    expect(sameMiterSlot(b10, { ...b10, biscuit: '20' })).toBe(false);
    const { id: _id, ...noId } = b10;
    expect(sameMiterSlot(b10, { ...noId })).toBe(true);
  });
  it('copyMiterSlot keeps it', () => expect(copyMiterSlot(b10)).toEqual(b10));
  it('mirroring along each dimension keeps it, and is its own inverse', () => {
    for (const d of DIMENSION_ORDER) {
      const m = mirrorMiterSlot(b10, d);
      expect(m.biscuit).toBe('10');
      expect(mirrorMiterSlot(m, d)).toEqual(b10);
    }
  });
});
