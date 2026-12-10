import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import { sameHardwareType, withHardwareTypes } from './hardwareModel';
import { initialHardwareRows, planHardwareTypes } from '../panels/hardwareTypesDraft';
import type { HardwareType } from './types';

/*
 * Hardware weight (fu 522, hardware weight spec §1, §3, §4; schema 53): a hardware type's per-piece `weight` (POUNDS), loaded; the
 * hardware term and the totals that add it.
 */

describe('schema 53: HardwareType.weight (fu 522)', () => {
  const raw = (list: object[], version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, hardwareTypes: list }));
  const type = (over: object = {}) => ({ id: 't1', name: 'Hinge', packSize: 1, pricePerPack: null, ...over });
  it('this build writes 53', () => expect(CURRENT_VERSION).toBe(53));
  it('keeps a finite weight > 0, in pounds, beside the markers', () => {
    const got = migrateDocument(raw([type({ weight: 0.125 }), type({ id: 't2', name: '#20 biscuits', packSize: 100, biscuit: '20', weight: 0.004 })])).hardwareTypes;
    expect(got[0]).toEqual({ id: 't1', name: 'Hinge', packSize: 1, pricePerPack: null, weight: 0.125 });
    expect(got[1]).toMatchObject({ biscuit: '20', weight: 0.004 });
  });
  it.each([0, -0.5, Number.NaN, Number.POSITIVE_INFINITY, '2 oz', null, true])('a weight of %j drops the FIELD, the type kept', (w) => {
    const got = migrateDocument(raw([type({ weight: w })])).hardwareTypes;
    expect(got).toHaveLength(1);
    expect('weight' in got[0]!).toBe(false);
  });
  it('a v52 file loads with no weight anywhere', () => {
    expect(JSON.stringify(migrateDocument(raw([type()], 52)))).not.toContain('weight"');
  });
  it('a v54 file is refused by the newer-version gate', () => {
    expect(() => migrateDocument(raw([type({ weight: 1 })], 54))).toThrow(/newer version of Sloyd/i);
  });
});

describe('every copy site carries `weight` (fu 522)', () => {
  const hinge: HardwareType = { id: 't1', name: 'Hinge', packSize: 1, pricePerPack: null, weight: 0.125 };
  it('sameHardwareType tells two types apart by weight alone, so a weight edit is never a no-op', () => {
    expect(sameHardwareType(hinge, { ...hinge })).toBe(true);
    expect(sameHardwareType(hinge, { ...hinge, weight: 0.25 })).toBe(false);
    const { weight: _w, ...none } = hinge;
    expect(sameHardwareType(hinge, none)).toBe(false);
    const doc = { ...createDocument('T'), hardwareTypes: [hinge] };
    expect(withHardwareTypes(doc, [{ ...hinge, weight: 0.25 }])).not.toBe(doc);
  });
  it('a Save of an untouched row keeps the stored weight (no change at all)', () => {
    expect(planHardwareTypes(initialHardwareRows([hinge]), [hinge], { usedBy: () => 0 })).toBeNull();
  });
  it('a Save that renames a row keeps its weight', () => {
    const rows = initialHardwareRows([hinge]).map((r) => ({ ...r, draft: { ...r.draft, name: 'Butt hinge' } }));
    expect(planHardwareTypes(rows, [hinge], { usedBy: () => 0 })).toEqual([{ ...hinge, name: 'Butt hinge' }]);
  });
});
