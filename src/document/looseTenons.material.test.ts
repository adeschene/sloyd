import { describe, expect, it } from 'vitest';
import { buildCutList } from './document';
import type { FlatDocument } from './types';
import { dominoDoorFrame, rawPair, withMortisePatch } from './looseTenonFixtures';
import { dominoOf, looseTenonJoints, looseTenonOf } from './looseTenons';

// A picked loose-tenon material (fu 900, spec §4): `looseTenonOf` reads `material` when BOTH halves store it alike, else part A's.
// `rawPair()`: [Bottom rail (oak, part A, rb-0), Left stile (pine, sl-b)].

const tenon = (flat: FlatDocument) => {
  const [j] = looseTenonJoints(flat);
  return looseTenonOf(flat, j!, 0);
};
const both = (flat: FlatDocument, material: string) =>
  withMortisePatch(withMortisePatch(flat, 0, 'rb-0', { material }), 1, 'sl-b', { material });

describe('the pair material (spec §4)', () => {
  it('both halves maple → maple, picked', () => {
    const t = tenon(both(rawPair(), 'maple'));
    expect(t.material).toBe('maple');
    expect(t.picked).toBe(true);
  });
  it("only one half picked → part A's, not picked", () => {
    const t = tenon(withMortisePatch(rawPair(), 1, 'sl-b', { material: 'maple' }));
    expect(t.material).toBe('oak');
    expect(t.picked).toBe(false);
  });
  it("halves disagree → part A's, not picked", () => {
    const t = tenon(withMortisePatch(withMortisePatch(rawPair(), 0, 'rb-0', { material: 'maple' }), 1, 'sl-b', { material: 'ash' }));
    expect(t.material).toBe('oak');
    expect(t.picked).toBe(false);
  });
  it("no pick → part A's, not picked, the numbers unchanged", () => {
    const t = tenon(rawPair());
    expect(t).toEqual({ thickness: 0.25, width: 2, length: 2, material: 'oak', picked: false, round: false });
  });
  it("a pick equal to part A's material is still picked (C10)", () => {
    const t = tenon(both(rawPair(), 'oak'));
    expect(t.material).toBe('oak');
    expect(t.picked).toBe(true);
  });
  it('a Domino pair takes the pick and is still a Domino', () => {
    const ids = ['sl-b', 'rb-0'];
    let flat = dominoDoorFrame('5x30');
    flat = withMortisePatch(withMortisePatch(flat, 0, 'sl-b', { material: 'maple' }), 2, 'rb-0', { material: 'maple' });
    const j = looseTenonJoints(flat).find((x) => ids.includes(x.pairs[0]!.ma) && ids.includes(x.pairs[0]!.mb))!;
    expect(dominoOf(flat, j, 0)).toBe('5x30');
    expect(looseTenonOf(flat, j, 0).material).toBe('maple');
  });
});

describe('the cut list reads the pair material', () => {
  it('a picked maple tenon lists as maple', () => {
    const rows = buildCutList(both(rawPair(), 'maple')).looseTenons!.rows;
    expect(rows.map((r) => r.material)).toEqual(['maple']);
  });
  it('a Domino pair with a pick still has no cut-list row', () => {
    let flat = dominoDoorFrame('5x30');
    flat = { ...flat, boards: flat.boards.map((b) => ({ ...b, mortises: b.mortises!.map((m) => ({ ...m, material: 'maple' })) })) };
    expect(buildCutList(flat).looseTenons).toBeUndefined();
  });
});
