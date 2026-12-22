import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import type { Board } from './types';

/** Schema 40 (through splines spec §3, §6a, §7): a miter slot's `through` and `material`. No step; a malformed entry DROPS. */
describe('schema 40: MiterSlot.through and .material (through splines spec §3, §6a)', () => {
  const base = { id: 'b1', name: 'Front', length: 20, width: 6, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const stopped = { id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
  const through = { id: 't1', end: 'min', through: true, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
  const at = (version: number, miterSlots?: unknown, extra: Record<string, unknown> = {}) =>
    migrateDocument({ ...createDocument('T'), version, ...extra, boards: [{ ...base, ...(miterSlots === undefined ? {} : { miterSlots }) }] });
  const slotsOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).miterSlots;

  it('this build writes 45', () => expect(CURRENT_VERSION).toBe(93));

  it('round-trips a through slot, and a stopped slot with a material', () => {
    expect(slotsOf(at(40, [through]))).toEqual([through]);
    expect(Object.keys(slotsOf(at(40, [through]))![0]!)).toEqual(['id', 'end', 'through', 'insetFrom', 'inset', 'short', 'depth']);
    expect(slotsOf(at(40, [{ ...stopped, material: 'walnut' }]))).toEqual([{ ...stopped, material: 'walnut' }]);
    expect(slotsOf(at(40, [{ ...through, material: 'oak' }]))).toEqual([{ ...through, material: 'oak' }]);
  });

  it('drops each malformed entry and keeps the part', () => {
    const bad: unknown[] = [
      { ...through, through: false }, { ...through, through: 'yes' }, { ...through, through: 1 },
      { ...through, station: 0.5 }, { ...through, long: 2 }, { ...through, stationFrom: 'min' },
      { ...stopped, long: undefined }, { ...stopped, station: undefined }, { ...stopped, stationFrom: undefined },
      { ...stopped, through: false },
    ];
    for (const b of bad) {
      const doc = at(40, [b]);
      expect(doc.boards, JSON.stringify(b)).toHaveLength(1);
      expect('miterSlots' in doc.boards[0]!, JSON.stringify(b)).toBe(false);
    }
    expect(slotsOf(at(40, [{ ...through, through: false }, through]))).toEqual([through]);
  });

  it('an unknown material id drops the KEY and keeps the slot; a built-in or custom one is kept', () => {
    expect(slotsOf(at(40, [{ ...stopped, material: 'no-such-wood' }]))).toEqual([stopped]);
    expect(slotsOf(at(40, [{ ...through, material: 7 }]))).toEqual([through]);
    expect(slotsOf(at(40, [{ ...stopped, material: 'maple' }]))).toEqual([{ ...stopped, material: 'maple' }]);
    const custom = { id: 'm-s-abcd1234', kind: 'solid', label: 'Bubinga', color: '#aa5533' };
    const doc = at(40, [{ ...through, material: 'm-s-abcd1234' }], { materials: [custom] });
    expect(slotsOf(doc)).toEqual([{ ...through, material: 'm-s-abcd1234' }]);
  });

  it('a through slot sorts first at its end on load', () => {
    expect(slotsOf(at(40, [{ ...stopped, station: 0 }, through]))!.map((s) => s.id)).toEqual(['t1', 's1']);
  });

  it('a schema-39 fixture loads to the same bytes (the slot list; version aside)', () => {
    const doc = at(39, [stopped]);
    expect(doc.version).toBe(93);
    expect(JSON.stringify(slotsOf(doc))).toBe(JSON.stringify([stopped]));
  });

  it('a document saved at 46 is refused', () => {
    expect(() => at(93, [through])).toThrow(/newer version/);
  });
});
