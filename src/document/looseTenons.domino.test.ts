import { describe, expect, it } from 'vitest';
import type { FlatDocument } from './types';
import { dominoDims } from './dominos';
import { looseTenonJoints, looseTenonOf, dominoOf } from './looseTenons';
import { rawPair, withMortisePatch } from './looseTenonFixtures';
const METRIC_MM: FlatDocument['units'] = { display: 'metric-mm', precision: 16 };

const MM = 25.4;
const C = 1 / 16;
/** rawPair (rail rb-0 on part 0, stile sl-b on part 1) with both mortises a 5 x 19 mm section, depths 15 mm + c. */
function pair(ma: object = { domino: '5x30' }, mb: object = { domino: '5x30' }, units?: FlatDocument['units']): FlatDocument {
  const sec = { long: 19 / MM, short: 5 / MM, depth: 15 / MM + C };
  let f = withMortisePatch(rawPair(), 0, 'rb-0', { ...sec, ...ma });
  f = withMortisePatch(f, 1, 'sl-b', { ...sec, ...mb });
  return units ? { ...f, units } : f;
}
const run = (f: FlatDocument) => {
  const js = looseTenonJoints(f);
  expect(js).toHaveLength(1);
  return dominoOf(f, js[0]!, 0);
};

describe('dominoOf (fu 899, spec §5)', () => {
  it('both halves marked the same, section and depth confirm: that size', () => {
    expect(run(pair())).toBe('5x30');
  });
  it('one half marked: null', () => {
    expect(run(pair({ domino: '5x30' }, { domino: undefined }))).toBeNull();
  });
  it('two different sizes: null', () => {
    expect(run(pair({ domino: '5x30' }, { domino: '6x40' }))).toBeNull();
  });
  it('both marked 6x40 but section 5 x 19: null', () => {
    expect(run(pair({ domino: '6x40' }, { domino: '6x40' }))).toBeNull();
  });
  it('a depth under l/2 on one half: null', () => {
    expect(run(pair({ domino: '5x30' }, { domino: '5x30', depth: 14 / MM }))).toBeNull();
  });
  it('a depth exactly l/2 passes', () => {
    expect(run(pair({ domino: '5x30' }, { domino: '5x30', depth: 15 / MM }))).toBe('5x30');
  });
  it('the section stored the other pairing (long = T, short = W): still 5x30', () => {
    const o = { long: 5 / MM, short: 19 / MM };
    expect(run(pair({ domino: '5x30', ...o }, { domino: '5x30', ...o }))).toBe('5x30');
  });
});

describe('looseTenonOf for a Domino', () => {
  it("returns the catalogue's tenon, length exactly the table's, part A's material", () => {
    const f = pair();
    const t = looseTenonOf(f, looseTenonJoints(f)[0]!, 0);
    const d = dominoDims('5x30');
    expect(t.length).toBe(30 / MM);
    expect(t).toEqual({ thickness: d.thickness, width: d.width, length: d.length, material: 'oak', picked: false, round: true });   // a Domino is round (fu 898)
  });
  it('a units switch to metric keeps the Domino and the length', () => {
    const f = pair(undefined, undefined, METRIC_MM);
    const js = looseTenonJoints(f);
    expect(js).toHaveLength(1);
    expect(dominoOf(f, js[0]!, 0)).toBe('5x30');
    expect(looseTenonOf(f, js[0]!, 0).length).toBe(30 / MM);
  });
  it('an unmarked pair is unchanged: da + db - 2c', () => {
    const f = pair({ domino: undefined }, { domino: undefined });
    const t = looseTenonOf(f, looseTenonJoints(f)[0]!, 0);
    expect(t.length).toBeCloseTo(2 * (15 / MM + C) - 2 * C, 12);
    expect(t.thickness).toBe(5 / MM);
    expect(t.width).toBe(19 / MM);
  });
});
