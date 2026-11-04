import { describe, expect, it } from 'vitest';
import { lowerMiterKeys, mirrorMiterKey, mirrorMiterKeys, withMiterKeys } from './miterKeys';
import { mirrorFeatures, mirrorPart } from './frames';
import { chiralAngled, chiralPart } from './turnFixtures';
import type { Board, Dimension, MiterKey, Posture } from './types';

/**
 * Keyed miters Task 2 (spec §3 "Mirrors", inv 44): a kerf reflects by flag flips only (along `length` the `end`, along its
 * own `line` `from`, along the third dimension nothing), re-sorted canonically, and `lowerMiterKeys` is its exact inverse.
 * On `chiralPart` (never a symmetric fixture), with a FRAME miter (the miter slopes along width, so the corner's edge runs
 * along thickness: `line: 'thickness'`) and a CASE miter (`chiralAngled`'s `a2` slopes along thickness: `line: 'width'`).
 */
const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const flip = (f: unknown) => (f === 'min' ? 'max' : 'min');

/** chiralPart with a frame miter at the length MAX end (along width, long point at min). */
const framed = (posture: Posture = 'flat'): Board => ({
  ...chiralPart(posture),
  angleCuts: [{ id: 'a2', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [6, 6]] }],
});

const frameKey: MiterKey = { id: 'f1', end: 'max', line: 'thickness', from: 'min', at: 0.25, kerf: 0.125, depth: 0.5 };
const caseKey: MiterKey = { id: 'c1', end: 'max', line: 'width', from: 'min', at: 1.5, kerf: 0.125, depth: 0.75, material: 'walnut' };

const CASES: [string, () => Board, MiterKey][] = [
  ['frame miter (line thickness)', () => withMiterKeys(framed(), [frameKey]), frameKey],
  ['case miter (line width)', () => withMiterKeys(chiralAngled('flat'), [caseKey]), caseKey],
];

/** Which flag a mirror along `d` flips on kerf `k`, hand-worked from spec §3 (null: nothing). */
const flagFor = (k: MiterKey, d: Dimension): keyof MiterKey | null => (d === 'length' ? 'end' : d === k.line ? 'from' : null);

describe('mirrorMiterKeys / lowerMiterKeys (inv 44, by flag flips)', () => {
  for (const [name, part, key] of CASES) {
    it.each(DIMS)(`${name}: along %s flips exactly its own flag (or none); every number, material and the id stay`, (d) => {
      const [m] = mirrorMiterKeys(part().miterKeys!, d);
      const f = flagFor(key, d);
      expect(m).toEqual(f ? { ...key, [f]: flip(key[f]) } : key);
      expect(m).not.toBe(key);
    });

    it.each(DIMS)(`${name}: mirror along %s then lower returns the stored list exactly (the SAME array, the same objects)`, (d) => {
      const stored = part().miterKeys!;
      const lowered = lowerMiterKeys(stored, { miterKeys: mirrorMiterKeys(stored, d) }, d);
      expect(lowered.miterKeys).toBe(stored);
      expect(lowered.miterKeys).toEqual([key]);
    });
  }

  it('the hand-worked table: a thickness mirror leaves a case kerf alone and flips a frame kerf; width the reverse', () => {
    expect(mirrorMiterKey(caseKey, 'thickness')).toEqual(caseKey);
    expect(mirrorMiterKey(frameKey, 'thickness')).toEqual({ ...frameKey, from: 'max' });
    expect(mirrorMiterKey(caseKey, 'width')).toEqual({ ...caseKey, from: 'max' });
    expect(mirrorMiterKey(frameKey, 'width')).toEqual(frameKey);
    expect(mirrorMiterKey(caseKey, 'length')).toEqual({ ...caseKey, end: 'min' });
  });

  it('an end flip re-sorts canonically (min end first, then at), and lowering restores the stored order', () => {
    const a: MiterKey = { ...frameKey, id: 'a', end: 'min', at: 3 };
    const z: MiterKey = { ...frameKey, id: 'z', end: 'max', at: 1 };
    const stored = withMiterKeys(framed(), [z, a]).miterKeys!;
    expect(stored.map((k) => k.id)).toEqual(['a', 'z']);
    const m = mirrorMiterKeys(stored, 'length');
    expect(m.map((k) => [k.id, k.end])).toEqual([['z', 'min'], ['a', 'max']]);
    expect(lowerMiterKeys(stored, { miterKeys: m }, 'length').miterKeys).toBe(stored);
    expect(mirrorMiterKeys(stored, 'thickness').map((k) => k.id)).toEqual(['a', 'z']);
  });

  it('the SAME array when empty; an edited draft lowers to a fresh kerf, an untouched one to its stored object', () => {
    const none: MiterKey[] = [];
    expect(mirrorMiterKeys(none, 'length')).toBe(none);
    const a: MiterKey = { ...frameKey, id: 'a', end: 'min' };
    const stored = withMiterKeys(framed(), [a, frameKey]).miterKeys!;
    const draft = mirrorMiterKeys(stored, 'thickness').map((k) => (k.id === 'f1' ? { ...k, depth: 0.625 } : k));
    const out = lowerMiterKeys(stored, { miterKeys: draft }, 'thickness').miterKeys!;
    expect(out).not.toBe(stored);
    expect(out[0]).toBe(stored[0]);
    expect(out[1]).toEqual({ ...frameKey, depth: 0.625 });
  });

  it('a draft with none adds no key', () => {
    const stored = withMiterKeys(framed(), [frameKey]).miterKeys!;
    expect('miterKeys' in lowerMiterKeys(stored, {}, 'length')).toBe(false);
    expect('miterKeys' in lowerMiterKeys(stored, { miterKeys: [] }, 'length')).toBe(false);
  });
});

describe('mirrorFeatures / mirrorPart carry the kerfs (frames.ts, the mirrored-instance step)', () => {
  it('a flat part mirrors along length (end flips); an upright one along width (a case kerf\'s from flips, a frame kerf\'s nothing)', () => {
    const flatCase = withMiterKeys(chiralAngled('flat'), [caseKey]);
    expect(mirrorFeatures(flatCase).miterKeys).toEqual([{ ...caseKey, end: 'min' }]);
    expect(mirrorPart(flatCase).miterKeys).toEqual([{ ...caseKey, end: 'min' }]);
    expect(mirrorFeatures(withMiterKeys(chiralAngled('upright'), [caseKey])).miterKeys).toEqual([{ ...caseKey, from: 'max' }]);
    expect(mirrorFeatures(withMiterKeys(framed('upright'), [frameKey])).miterKeys).toEqual([frameKey]);
  });

  it('a key-free part gains no key (G5)', () => {
    expect('miterKeys' in mirrorFeatures(chiralAngled('flat'))).toBe(false);
    expect('miterKeys' in mirrorPart(chiralAngled('upright'))).toBe(false);
  });
});
