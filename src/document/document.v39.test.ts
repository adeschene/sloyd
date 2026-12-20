import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import type { Board } from './types';

/** Schema 39 (splined miters spec §3, §8): a part's `miterSlots`. No step; a malformed entry DROPS, the part kept. */
describe('schema 39: Board.miterSlots (splined miters spec §3)', () => {
  const base = { id: 'b1', name: 'Front', length: 20, width: 6, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const slot = { id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
  const at = (version: number, miterSlots?: unknown, extra: unknown[] = []) =>
    migrateDocument({ ...createDocument('T'), version, boards: [{ ...base, ...(miterSlots === undefined ? {} : { miterSlots }) }, ...extra] });
  const slotsOf = (doc: { boards: unknown[] }, i = 0) => (doc.boards[i] as Board).miterSlots;

  it('this build writes 45 (schemas 40 to 44 are document.v40.test.ts to document.v44.test.ts; 45 is dominoLoad.test.ts)', () => expect(CURRENT_VERSION).toBe(80));

  it('round-trips a slot', () => {
    expect(slotsOf(at(39, [slot]))).toEqual([slot]);
  });

  it('drops each malformed entry and keeps the part', () => {
    const bad: unknown[] = [
      null, 'x', 5,
      { ...slot, end: 'top' }, { ...slot, stationFrom: 'mid' }, { ...slot, insetFrom: 'mid' },
      { ...slot, long: 0 }, { ...slot, short: -1 }, { ...slot, depth: NaN }, { ...slot, station: -0.1 }, { ...slot, inset: -0.1 },
      { ...slot, long: Infinity }, { ...slot, depth: '1' }, { ...slot, depth: 0 },
    ];
    for (const b of bad) {
      const doc = at(39, [b]);
      expect(doc.boards, JSON.stringify(b)).toHaveLength(1);
      expect('miterSlots' in doc.boards[0]!, JSON.stringify(b)).toBe(false);
    }
    expect(slotsOf(at(39, [{ ...slot, long: 0 }, slot]))).toEqual([slot]);
  });

  it('keeps station 0 and inset 0 (well-formed, faulted later)', () => {
    expect(slotsOf(at(39, [{ ...slot, station: 0 }]))).toEqual([{ ...slot, station: 0 }]);
    expect(slotsOf(at(39, [{ ...slot, inset: 0 }]))).toEqual([{ ...slot, inset: 0 }]);
  });

  it('re-mints a duplicate id on one board for the LATER slot only; the same id on two boards is kept', () => {
    const two = slotsOf(at(39, [slot, { ...slot, station: 5 }]))!;
    expect(two[0]!.id).toBe('s1');
    expect(two[1]!.id).not.toBe('s1');
    expect(two[1]!.station).toBe(5);
    const doc = at(39, [slot], [{ ...base, id: 'b2', name: 'Back', miterSlots: [slot] }]);
    expect(slotsOf(doc, 0)![0]!.id).toBe('s1');
    expect(slotsOf(doc, 1)![0]!.id).toBe('s1');
  });

  it('a schema-38 document loads byte for byte as before (version aside), with no miterSlots key', () => {
    const doc = at(38);
    expect(doc.version).toBe(80);
    expect(JSON.stringify(doc.boards)).toBe(
      '[{"id":"b1","name":"Front","position":[0,0,0],"rotation":0,"length":20,"width":6,"thickness":0.75,"posture":"flat","grain":"length","material":"oak","cuts":[],"angleCuts":[],"holes":[],"curves":[],"profiles":[],"bands":[],"cornerRule":"long","hardware":[]}]',
    );
    expect(JSON.stringify(doc)).not.toContain('miterSlots');
  });

  it('a document saved at 46 is refused', () => {
    expect(() => at(80, [slot])).toThrow(/newer version/);
  });
});
