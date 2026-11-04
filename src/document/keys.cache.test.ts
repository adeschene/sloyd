import { describe, expect, it } from 'vitest';
import { createDocument } from './document';
import { flatDocument } from './tree';
import type { BandType, Board, FlatDocument } from './document';
import { BOX, boxParts } from './splineFixtures';
import { BUILT_IN_BAND } from './bandModel';
import { miterKeysOf } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { applyKeys, cleanKerfIds, keyJoints, keyPlan } from './keyedMiters';

// The fault-free kerf cache (final review I1): `cleanKerfIds` is `miterKeyFaults` per kerf, cached per part on everything but
// the part's place (a drag writes only `position`), so `keyJoints` stops re-judging every kerf on every drag frame. Each case
// re-uses ONE part id, so a stale slot would be read back: the cached answer must equal the decider's, edit after edit.

function keyedBox(count = 8): FlatDocument {
  const doc = { ...createDocument('Box'), boards: boxParts(0.75) };
  const plan = keyPlan(doc, BOX, { count, kerf: null, depth: null, material: null });
  if (typeof plan === 'string') throw new Error(plan);
  return flatDocument(applyKeys(doc, plan));
}
const direct = (b: Board, bt: readonly BandType[] | undefined) =>
  miterKeysOf(b).filter((k) => miterKeyFaults(b, k, bt).length === 0).map((k) => k.id);
const cached = (b: Board, bt: readonly BandType[] | undefined) => {
  const ids = cleanKerfIds(b, bt);
  return miterKeysOf(b).filter((k) => ids.has(k.id)).map((k) => k.id);
};
const agree = (b: Board, bt: readonly BandType[] | undefined) => {
  const want = direct(b, bt);
  expect(cached(b, bt)).toEqual(want);
  return want;
};

describe('cleanKerfIds (the fault-free kerf cache)', () => {
  const doc = keyedBox();
  const front = doc.boards[0]!;
  const bt = doc.bandTypes;

  it('a cached and an uncached call agree, and a move (position only) reads the same set', () => {
    const all = agree(front, bt);
    expect(all).toHaveLength(16);
    // The second call is the cached one: same answer.
    expect(cached(front, bt)).toEqual(all);
    const moved = { ...front, position: [front.position[0] + 1e-6, front.position[1], front.position[2] + 3] as Board['position'] };
    expect(agree(moved, bt)).toEqual(all);
  });

  it('a kerf edit invalidates: one kerf too deep drops out', () => {
    agree(front, bt);
    const ks = miterKeysOf(front);
    const deep = { ...front, miterKeys: ks.map((k, i) => (i === 3 ? { ...k, depth: 50 } : k)) };
    const got = agree(deep, bt);
    expect(got.length).toBeLessThan(16);   // its hull may also meet a neighbour's (conservative)
    expect(got).not.toContain(ks[3]!.id);
    expect(agree(front, bt)).toHaveLength(16);
  });

  it('a geometry edit invalidates: the miters removed leaves no fault-free kerf', () => {
    agree(front, bt);
    expect(agree({ ...front, angleCuts: [] }, bt)).toEqual([]);
    expect(agree({ ...front, length: front.length - 1e-6 }, bt)).toHaveLength(16);
  });

  it('a band or band type edit invalidates (what `geometryKey` does not read)', () => {
    const banded: Board = { ...front, bands: [{ side: { across: 'width', from: 'min' }, type: BUILT_IN_BAND.id }] };
    const known = [BUILT_IN_BAND];
    const clean = agree(banded, known);
    // An unknown band type meets every kerf (bandsMeet): the precondition that the two answers differ.
    const unknown = agree(banded, []);
    expect(unknown).not.toEqual(clean);
    expect(agree(banded, known)).toEqual(clean);
    expect(agree(banded, undefined)).toEqual(direct(banded, undefined));
    // The band alone (same band types): the plain part's slot must not answer for the banded part.
    expect(agree(front, [])).toHaveLength(16);
    expect(agree(banded, [])).toEqual(unknown);
  });

  it('keyJoints reads the same joints on a moved box as on the box (cache hit) and as before', () => {
    const before = keyJoints(doc);
    expect(before.map((j) => j.pairs.length)).toEqual([8, 8, 8, 8]);
    const moved = { ...doc, boards: doc.boards.map((b) => ({ ...b, position: [b.position[0] + 2, b.position[1], b.position[2]] as Board['position'] })) };
    expect(keyJoints(moved)).toEqual(before);
  });
});
