import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createDocument, migrateDocument } from './document';
import type { Board } from './types';

/** Schema 42 (biscuits spec §3, §7): a miter slot's `biscuit` and a hardware type's `biscuit` marker. No step. */
describe('schema 42: MiterSlot.biscuit and HardwareType.biscuit (biscuits spec §3, §7)', () => {
  const base = { id: 'b1', name: 'Front', length: 20, width: 6, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const slot = { id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.15, depth: 0.4, biscuit: '10' };
  const at = (version: number, miterSlots?: unknown, extra: Record<string, unknown> = {}) =>
    migrateDocument({ ...createDocument('T'), version, ...extra, boards: [{ ...base, ...(miterSlots === undefined ? {} : { miterSlots }) }] });
  const slotsOf = (doc: { boards: unknown[] }) => (doc.boards[0] as Board).miterSlots;

  it('this build writes 45', () => expect(CURRENT_VERSION).toBe(92));

  it('round-trips a biscuit slot byte for byte, the key after depth', () => {
    const out = slotsOf(at(42, [slot]))!;
    expect(out).toEqual([slot]);
    expect(JSON.stringify(out[0])).toBe(JSON.stringify(slot));
    expect(Object.keys(out[0]!)).toEqual(['id', 'end', 'stationFrom', 'station', 'long', 'insetFrom', 'inset', 'short', 'depth', 'biscuit']);
  });

  it('drops the SLOT for an unknown size, a number, or a through slot', () => {
    const through = { id: 't', end: 'min', through: true, insetFrom: 'min', inset: 0.25, short: 0.15, depth: 0.4, biscuit: '20' };
    for (const bad of [{ ...slot, biscuit: '5' }, { ...slot, biscuit: 20 }, { ...slot, biscuit: null }, through]) {
      const d = at(42, [bad, { ...slot, id: 'good', biscuit: undefined }]);
      expect(d.boards).toHaveLength(1);
      expect(slotsOf(d)!.map((s) => s.id), JSON.stringify(bad)).toEqual(['good']);
    }
    expect((at(42, [{ ...slot, biscuit: '5' }]).boards[0] as object)).not.toHaveProperty('miterSlots');
  });

  it('drops only the material of a biscuit slot', () => {
    expect(slotsOf(at(42, [{ ...slot, material: 'walnut' }]))).toEqual([slot]);
  });

  it('keeps a biscuit slot whose long is shorter than its biscuit (faulted later)', () => {
    expect(slotsOf(at(42, [{ ...slot, long: 0.1 }]))).toEqual([{ ...slot, long: 0.1 }]);
  });

  describe('hardware types', () => {
    const t = (id: string, name: string, biscuit?: unknown) => ({ id, name, packSize: 100, pricePerPack: 5, ...(biscuit === undefined ? {} : { biscuit }) });
    const types = (raw: unknown[]) => at(42, undefined, { hardwareTypes: raw }).hardwareTypes;
    it('round-trips a marker', () => expect(types([t('a', 'B20', '20')])).toEqual([t('a', 'B20', '20')]));
    it('drops an unknown marker and keeps the type', () => {
      for (const m of ['5', 20, null, true]) expect(types([t('a', 'X', m)]), String(m)).toEqual([t('a', 'X')]);
    });
    it('a second type marking a size loses its marker, the first keeps it', () => {
      expect(types([t('a', 'One', '20'), t('b', 'Two', '20'), t('c', 'Three', '10')])).toEqual([t('a', 'One', '20'), t('b', 'Two'), t('c', 'Three', '10')]);
    });
  });

  it('a schema-41 file loads to the same bytes as before, no biscuit key anywhere', () => {
    const plain = { id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
    const d = at(41, [plain], { hardwareTypes: [{ id: 'h', name: 'Hinge', packSize: 2, pricePerPack: null }] });
    expect(JSON.stringify((d.boards[0] as Board).miterSlots)).toBe('[{"id":"s1","end":"min","stationFrom":"min","station":0.5,"long":2,"insetFrom":"min","inset":0.25,"short":0.125,"depth":0.25}]');
    expect(JSON.stringify(d.hardwareTypes)).toBe('[{"id":"h","name":"Hinge","packSize":2,"pricePerPack":null}]');
    expect(JSON.stringify(d)).not.toContain('biscuit');
  });

  it('refuses a document at 46', () => {
    expect(() => migrateDocument({ ...createDocument('T'), version: 93 })).toThrow(DocumentError);
  });
});
