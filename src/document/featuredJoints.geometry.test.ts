import { describe, expect, it } from 'vitest';
import { expectEdgesOnSurface, expectIntersection, featureEdgesInZone, featuredCases, insideFaceControl, mirrorsAlongJ } from './featuredJointFixtures';
import { dovetailsOf } from './dovetailModel';

/**
 * Joints on featured parts (spec §3.4, plan Task 1): the geometry oracle. For every ADMITTED pairing (`featuredCases`, each
 * built by hand), a part carrying both a corner joint and a feature clear of it keeps exactly the wood the joint keeps AND
 * the feature keeps (volume, a point grid, a watertight mesh), and its edge lines lie on its surface with nothing of the
 * feature's drawn into the joint (inv 16).
 */
const CASES = featuredCases();

describe('the fixtures are what they claim', () => {
  it('eight cases', () => expect(CASES.map((c) => c.name.split(':')[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']));
  it('case 7 is case 1 at turn 90; case 8 is case 3 upright, mirrored along J (its tails stay at length max: a palindrome)', () => {
    expect(CASES[6]!.both.rotation).toBe(90);
    expect(CASES[0]!.both.rotation).toBe(0);
    const m = CASES[7]!;
    expect(mirrorsAlongJ(m.both)).toBe(true);
    expect(dovetailsOf(m.both).map((d) => [d.dim, d.end])).toEqual([['length', 'max']]);
    // The arch and the stopped profile moved to the width max side.
    expect(m.both.curves[0]!.vFrom).toBe('max');
    expect(m.both.profiles[0]!.run).toMatchObject({ start: { side: { across: 'width', from: 'max' } } });
  });
});

describe('the two-way intersection oracle (spec §3.4): both = joint ∩ feature', () => {
  it.each(CASES.map((c) => [c.name, c] as const))('%s', (_name, c) => expectIntersection(c));
});

describe('edges (inv 16): on the surface, and the feature draws nothing into the joint', () => {
  it.each(CASES.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expectEdgesOnSurface(c);
    expect(featureEdgesInZone(c)).toEqual([]);
  });
  it('the zone check sees a feature in the joint: the control, a roundover loop on case 1\'s INSIDE face (its sockets)', () => {
    expect(featureEdgesInZone(insideFaceControl()).length).toBeGreaterThan(0);
  });
});
