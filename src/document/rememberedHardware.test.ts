import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import type { HardwareType, SloydDocument } from './document';
import { withRememberedHardware } from './hardwareModel';

const prev = createDocument('p');
const withTypes = (types: HardwareType[], base: SloydDocument = prev): SloydDocument => ({ ...base, hardwareTypes: types });
const newBiscuit: HardwareType = { id: 'b1', name: '#20 biscuits', packSize: 100, pricePerPack: null, biscuit: '20' };
const remembered: HardwareType = { id: 'r', name: 'Lamello', packSize: 1000, pricePerPack: 42, biscuit: '20', weight: 0.004 };

describe('withRememberedHardware', () => {
  it('fills a new unpriced biscuit type', () => {
    const r = withRememberedHardware(prev, withTypes([newBiscuit]), [remembered]);
    expect(r.hardwareTypes).toEqual([{ id: 'b1', name: '#20 biscuits', packSize: 1000, pricePerPack: 42, biscuit: '20', weight: 0.004 }]);
  });
  it('keeps an existing type', () => {
    const p = withTypes([newBiscuit]);
    const next = withTypes([{ ...newBiscuit }], p);
    expect(withRememberedHardware(p, next, [remembered])).toBe(next);
  });
  it('keeps a priced new type', () => {
    const next = withTypes([{ ...newBiscuit, pricePerPack: 5 }]);
    expect(withRememberedHardware(prev, next, [remembered])).toBe(next);
  });
  it('keeps a new unmarked type', () => {
    const next = withTypes([{ id: 'u', name: 'Screws', packSize: 1, pricePerPack: null }]);
    expect(withRememberedHardware(prev, next, [remembered])).toBe(next);
  });
  it('no weight for a Domino or dowel', () => {
    const dom: HardwareType = { id: 'd', name: 'Domino', packSize: 1, pricePerPack: null, domino: '5x30' };
    const dow: HardwareType = { id: 'w', name: 'Dowels', packSize: 1, pricePerPack: null, dowel: 0.375 };
    const r = withRememberedHardware(prev, withTypes([dom, dow]), [
      { id: 'a', name: 'a', packSize: 10, pricePerPack: 3, domino: '5x30', weight: 0.1 },
      { id: 'b', name: 'b', packSize: 20, pricePerPack: 4, dowel: 0.375, weight: 0.1 },
    ]);
    expect(r.hardwareTypes.map((t) => [t.pricePerPack, 'weight' in t])).toEqual([[3, false], [4, false]]);
  });
  it('same object when hardwareTypes is the same array', () => {
    expect(withRememberedHardware(prev, prev, [remembered])).toBe(prev);
  });
  it('same object for an empty remembered list', () => {
    const next = withTypes([newBiscuit]);
    expect(withRememberedHardware(prev, next, [])).toBe(next);
  });
  it('dowel matched within 1e-9 only', () => {
    const next = withTypes([{ id: 'w', name: 'Dowels', packSize: 1, pricePerPack: null, dowel: 0.375 }]);
    expect(withRememberedHardware(prev, next, [{ id: 'r', name: 'r', packSize: 9, pricePerPack: 1, dowel: 0.375 + 1e-6 }])).toBe(next);
  });
});
