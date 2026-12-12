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
    ['the built-in id as a solid', { ...solid, id: 'band-iron-on' }],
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
  it('a duplicate id keeps the first (and its name) and re-mints the later', () => {
    const out = validateBandLibrary([tape, { ...solid, id: 't1' }]);
    expect(out).toHaveLength(2);
    expect(out[0]!.id).toBe('t1');
    expect(out[0]!.name).toBe('Maple tape');
    expect(out[1]!.id).not.toBe('t1');
    expect(out[1]!.name).toBe('Maple edge');
  });
  it('a dropped entry never claims an id: a valid entry after an invalid one with the same id keeps it', () => {
    const out = validateBandLibrary([{ ...tape, id: 'x', tapeWidth: 0 }, { ...solid, id: 'x' }]);
    expect(out).toEqual([{ ...solid, id: 'x' }]);
  });
  it('keeps a `/` in an id (a type id is referenced, takeRefId)', () => {
    expect(validateBandLibrary([{ ...tape, id: 'a/b' }])[0]!.id).toBe('a/b');
  });
  it('renames the second of two equal names', () => {
    const out = validateBandLibrary([solid, { ...solid, id: 's9' }]);
    expect(out.map((t) => t.name)).toEqual(['Maple edge', 'Maple edge (1)']);
  });
  it('keeps the remembered built-in when it is a tape (fu 1039; was dropped before)', () => {
    const builtIn = { ...tape, id: 'band-iron-on', name: 'Iron-on veneer', pricePerFoot: 0.35 };
    expect(validateBandLibrary([builtIn, tape])).toEqual([builtIn, tape]);
    expect(validateBandLibrary([])).toEqual([]);
  });
});
