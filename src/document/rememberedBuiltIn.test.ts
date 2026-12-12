import { describe, expect, it } from 'vitest';
import { BUILT_IN_BAND, withRememberedBuiltIn } from './bandModel';
import { createDocument } from './document';
import type { BandType } from './types';

// fu 1039: a new project's untouched built-in tape takes the remembered one from the band library.
describe('withRememberedBuiltIn', () => {
  const remembered: BandType = { ...BUILT_IN_BAND, name: 'Maple veneer tape', tapeWidth: 0.8125, pricePerFoot: 0.35 };
  const other: BandType = { id: 't', name: 'Tape', kind: 'tape', thickness: 0, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.4 };
  it('fills a new document\'s built-in with every field of the remembered tape', () => {
    const doc = createDocument('Untitled');
    const out = withRememberedBuiltIn(doc, [other, remembered]);
    expect(out.bandTypes).toEqual([remembered]);
    expect(doc.bandTypes).toEqual([BUILT_IN_BAND]); // the input is not mutated
  });
  it('returns the same object with no remembered entry, a solid one, or one equal to the default', () => {
    const doc = createDocument('Untitled');
    expect(withRememberedBuiltIn(doc, [other])).toBe(doc);
    expect(withRememberedBuiltIn(doc, [{ id: BUILT_IN_BAND.id, name: 'x', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 }])).toBe(doc);
    expect(withRememberedBuiltIn(doc, [{ ...BUILT_IN_BAND }])).toBe(doc);
  });
  it('never overwrites a built-in already changed', () => {
    const doc = { ...createDocument('Untitled'), bandTypes: [{ ...BUILT_IN_BAND, pricePerFoot: 0.2 }] };
    expect(withRememberedBuiltIn(doc, [remembered])).toBe(doc);
  });
});
