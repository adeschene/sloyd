import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createDocument, migrateDocument, validateHardwareLibrary } from './document';
import { isCountedType } from './hardwareModel';
import type { HardwareType } from './types';

// fu 1093 (spec §1, schema 66): a bolt type DECLARES its size and length; a malformed declaration drops the FIELD, the type kept.
const raw = (types: unknown[], version = 66) => ({ ...JSON.parse(JSON.stringify(createDocument('T'))), version, hardwareTypes: types });
const type = (over: object = {}) => ({ id: 'h1', name: '5/16" × 1" hex bolts', packSize: 1, pricePerPack: null, ...over });
const load = (types: unknown[]) => migrateDocument(raw(types)).hardwareTypes;

describe('a bolt type declares its length (fu 1093, schema 66)', () => {
  it('this build writes 66', () => expect(CURRENT_VERSION).toBe(77));

  it('a 78 file is refused', () => expect(() => migrateDocument(raw([], 78))).toThrow(DocumentError));

  it('keeps a valid declaration, both sizes', () => {
    expect(load([type({ bolt: { size: '5/16', length: 1 } })])).toEqual([type({ bolt: { size: '5/16', length: 1 } })]);
    expect(load([type({ bolt: { size: 'M8', length: 40 / 25.4 } })])[0]!.bolt).toEqual({ size: 'M8', length: 40 / 25.4 });
  });

  it.each([
    ['a non-object', 5], ['null', null], ['an unknown size', { size: '3/8', length: 1 }], ['no size', { length: 1 }],
    ['length 0', { size: '5/16', length: 0 }], ['length -1', { size: '5/16', length: -1 }],
    ['a string length', { size: '5/16', length: '1' }], ['no length', { size: '5/16' }],
  ])('drops the field, keeps the type, for %s', (_n, bolt) => {
    const out = load([type({ bolt })]);
    expect(out).toHaveLength(1);
    expect('bolt' in out[0]!).toBe(false);
  });

  it('drops a NaN length (no JSON round trip)', () => {
    const out = migrateDocument({ ...raw([]), hardwareTypes: [type({ bolt: { size: '5/16', length: NaN } })] }).hardwareTypes;
    expect('bolt' in out[0]!).toBe(false);
  });

  it('strips extra keys', () =>
    expect(load([type({ bolt: { size: '5/16', length: 1, x: 2 } })])[0]!.bolt).toEqual({ size: '5/16', length: 1 }));

  it('two types may declare the same bolt', () =>
    expect(load([type({ bolt: { size: '5/16', length: 1 } }), type({ id: 'h2', name: 'Other', bolt: { size: '5/16', length: 1 } })])
      .map((t) => t.bolt)).toEqual([{ size: '5/16', length: 1 }, { size: '5/16', length: 1 }]));

  it('is written after the markers, before weight', () =>
    expect(Object.keys(load([type({ weight: 0.1, bolt: { size: '5/16', length: 1 } })])[0]!))
      .toEqual(['id', 'name', 'packSize', 'pricePerPack', 'bolt', 'weight']));

  it('is a declaration, not a counted marker', () =>
    expect(isCountedType(type({ bolt: { size: '5/16', length: 1 } }) as HardwareType)).toBe(false));

  it('the hardware library keeps a valid declaration and drops a malformed one', () => {
    expect(validateHardwareLibrary([type({ bolt: { size: 'M8', length: 1 } })])[0]!.bolt).toEqual({ size: 'M8', length: 1 });
    expect('bolt' in validateHardwareLibrary([type({ bolt: { size: 'M8', length: -1 } })])[0]!).toBe(false);
  });
});
