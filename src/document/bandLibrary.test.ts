import { describe, expect, it } from 'vitest';
import { validateBandLibrary } from './document';

const tape = { id: 't1', name: 'Maple tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.4 };
const solid = { id: 's1', name: 'Maple edge', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, widthAllowance: 0.0625, material: 'maple' };

describe('validateBandLibrary (fu 399)', () => {
  it('round-trips a tape, a built-in solid and a custom solid unchanged', () => {
    const custom = { ...solid, id: 's2', name: 'Custom edge', material: 'm-s-abc1' };
    expect(validateBandLibrary([tape, solid, custom])).toEqual([tape, solid, custom]);
  });
  it('reads a non-array as empty', () => {
    expect(validateBandLibrary(null)).toEqual([]);
    expect(validateBandLibrary({})).toEqual([]);
  });
  it.each([
    ['the built-in id', { ...tape, id: 'band-iron-on' }],
    ['a sheet material', { ...solid, material: 'plywood' }],
    ['a veneered custom material', { ...solid, material: 'm-v-abcd' }],
    ['a plain custom material', { ...solid, material: 'm-p-abcd' }],
    ['an unknown material', { ...solid, material: 'nope' }],
    ['an absent material', { ...solid, material: undefined }],
    ['an unknown kind', { ...tape, kind: 'weird' }],
    ['a solid of thickness 0', { ...solid, thickness: 0 }],
    ['a tape of width 0', { ...tape, tapeWidth: 0 }],
    ['a negative price', { ...tape, pricePerFoot: -1 }],
  ])('drops %s, never throwing, and keeps its neighbour', (_, bad) => {
    expect(validateBandLibrary([bad, solid])).toEqual([solid]);
  });
  it('a duplicate id keeps the first and re-mints the later', () => {
    const out = validateBandLibrary([tape, { ...solid, id: 't1' }]);
    expect(out).toHaveLength(2);
    expect(out[0]!.id).toBe('t1');
    expect(out[1]!.id).not.toBe('t1');
  });
  it('keeps a `/` in an id (a type id is referenced, takeRefId)', () => {
    expect(validateBandLibrary([{ ...tape, id: 'a/b' }])[0]!.id).toBe('a/b');
  });
  it('renames the second of two equal names', () => {
    const out = validateBandLibrary([solid, { ...solid, id: 's9' }]);
    expect(out.map((t) => t.name)).toEqual(['Maple edge', 'Maple edge (1)']);
  });
  it('never contains the built-in, even from an empty list', () => {
    expect(validateBandLibrary([])).toEqual([]);
    expect(validateBandLibrary([tape]).some((t) => t.id === 'band-iron-on')).toBe(false);
  });
});
