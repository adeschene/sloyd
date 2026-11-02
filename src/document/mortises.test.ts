import { createBoard } from './document';
import type { Dimension, Mortise } from './types';
import { MORTISE_FIELDS, copyMortise, hasMortises, lowerMortises, mirrorMortise, mirrorMortises, mortiseValues, mortisesOf, sameMortise, withMortises } from './mortises';

const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const m1: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.5, long: 2, short: 0.25, depth: 1 };
const m2: Mortise = { ...m1, id: 'm2', tiltAlong: 0.25, tiltAcross: -0.5, twist: 0.125 };

describe('mortises: the stored form (apron tenons spec §3.3)', () => {
  it('lists every field but id in the table', () => {
    expect(Object.keys(MORTISE_FIELDS).sort()).toEqual(['along', 'alongFrom', 'acrossFrom', 'depth', 'face', 'from', 'inset', 'long', 'short', 'station', 'tiltAcross', 'tiltAlong', 'twist'].sort());
  });
  it('a part with no key reads as none; withMortises(b, []) has no key', () => {
    const b = createBoard({ name: 'Leg' });
    expect(mortisesOf(b)).toEqual([]);
    expect(hasMortises(b)).toBe(false);
    const withIt = withMortises(b, [m1, m2]);
    expect(withIt.mortises).toEqual([m1, m2]);
    expect('mortises' in withMortises(withIt, [])).toBe(false);
    expect('mortises' in withMortises(b, [])).toBe(false);
  });
  it('sameMortise tells apart every field (twist and the tilts included) and ignores id', () => {
    expect(sameMortise(m2, { ...m2, id: 'z' } as Mortise)).toBe(true);
    for (const k of Object.keys(MORTISE_FIELDS) as (keyof typeof MORTISE_FIELDS)[]) {
      const v = m2[k];
      const changed = { ...m2, [k]: typeof v === 'number' ? v + 1 : k === 'face' ? 'thickness' : k === 'along' ? 'width' : v === 'min' ? 'max' : 'min' } as Mortise;
      expect(sameMortise(m2, changed), k).toBe(false);
    }
    expect(sameMortise(m1, { ...m1, twist: 0.5 })).toBe(false);
    expect(copyMortise(m2)).not.toBe(m2);
    expect(mortiseValues(m2)).toBe(mortiseValues(copyMortise(m2)));
  });
});

describe('mortises: mirrors (apron tenons spec §3.3, inv 44)', () => {
  it('mirror along each dimension is its own inverse, exactly', () => {
    for (const d of DIMS) {
      const m = mirrorMortises([m1, m2], d);
      expect(m, d).not.toEqual([m1, m2]);
      expect(mirrorMortises(m, d), d).toEqual([m1, m2]);
    }
  });
  it('flips the flag of d\'s role only; the numbers stay', () => {
    expect(mirrorMortise(m2, 'width')).toEqual({ ...m2, from: 'max' });
    expect(mirrorMortise(m2, 'length')).toEqual({ ...m2, alongFrom: 'min' });
    expect(mirrorMortise(m2, 'thickness')).toEqual({ ...m2, acrossFrom: 'max' });
  });
  it('an empty list comes back as the same array', () => {
    const e: Mortise[] = [];
    expect(mirrorMortises(e, 'width')).toBe(e);
  });
  it('lowerMortises returns the stored array when nothing changed', () => {
    const stored = [m1, m2];
    for (const d of DIMS) expect(lowerMortises(stored, { mortises: mirrorMortises(stored, d) }, d).mortises, d).toBe(stored);
  });
  it('lowerMortises maps an edit back through the mirror, and a draft with none adds no key', () => {
    const stored = [m1];
    const draft = { mortises: mirrorMortises([{ ...m1, long: 3 }], 'length') };
    expect(lowerMortises(stored, draft, 'length').mortises).toEqual([{ ...m1, long: 3 }]);
    expect('mortises' in lowerMortises(stored, {}, 'length')).toBe(false);
  });
});
