import { describe, expect, it } from 'vitest';
import type { Board, Definition, FlatDocument, SloydDocument } from './types';
import { createDocument } from './document';
import { flatDocument } from './tree';
import { doorFrame, plainDoorFrame, rawPair } from './looseTenonFixtures';
import { tenonStoolDocument } from './apronTenonsFixture';
import { looseTenonHalves } from './looseTenons';
import { mortiseClearance, mortisePrism, mortiseShapes } from './mortises';
import { IMPERIAL } from '../units/length';

/*
 * Loose tenon callouts Task 3 (fu 909; spec §5.1): `looseTenonHalves`, each joined mortise's engaged tenon wood (its prism from the
 * mouth to depth − c), part-local, keyed by flat board id, in part A's material on both halves.
 */
const C = mortiseClearance(IMPERIAL);
const DEPTH = 1 + 1 / 16;
const VOL = 2 * 0.25 * (DEPTH - C);
const near = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!) <= 1e-9;

/** Every half of `flat`: one piece each, volume `VOL`, every vertex inside its mortise, its mouth corners among its vertices. */
function checkHalves(flat: FlatDocument, want: Record<string, number>) {
  const halves = looseTenonHalves(flat);
  expect(Object.fromEntries([...halves].map(([id, hs]) => [id, hs.length]))).toEqual(want);
  for (const [id, hs] of halves) {
    const b = flat.boards.find((x) => x.id === id) as Board;
    const shapes = mortiseShapes(b);
    for (const h of hs) {
      expect(h.pieces).toHaveLength(1);
      const p = h.pieces[0]!;
      expect(p.volume).toBeCloseTo(VOL, 9);
      // Its mortise: the one whose mouth corners are all among the piece's vertices (from the mouth inward).
      const s = shapes.find((x) => x.mouth.every((c) => p.verts.some((v) => near(v, c))));
      expect(s).toBeDefined();
      for (const v of p.verts) for (const pl of mortisePrism(s!)) expect(pl.n[0] * v[0] + pl.n[1] * v[1] + pl.n[2] * v[2] + pl.d).toBeGreaterThanOrEqual(-1e-9);
    }
  }
}

describe('looseTenonHalves (fu 909)', () => {
  it('the door frame: two halves per part, each T × W × (depth − c) from the mouth inward', () => {
    checkHalves(doorFrame(), { 'stile-l': 2, 'stile-r': 2, 'rail-b': 2, 'rail-t': 2 });
  });

  it('both halves take part A\'s material (the lower world index)', () => {
    const flat = rawPair();
    const mats = (f: FlatDocument) => [...looseTenonHalves(f).values()].flat().map((h) => h.material);
    expect(mats(flat)).toEqual(['oak', 'oak']);
    expect(mats({ ...flat, boards: [...flat.boards].reverse() })).toEqual([flat.boards[1]!.material, flat.boards[1]!.material]);
    expect(flat.boards[1]!.material).not.toBe('oak');
  });

  it('turned 90 and mirrored as a placed definition: the same halves on every flat part', () => {
    const d: Definition = { id: 'd', boards: doorFrame().boards as Board[], instances: [], hardware: [] };
    for (const extra of [{ rotation: 90 as const }, { rotation: 0 as const, mirrored: true as const }]) {
      const doc: SloydDocument = { ...createDocument('F'), definitions: [d], instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], ...extra }] };
      checkHalves(flatDocument(doc), { 'i/stile-l': 2, 'i/stile-r': 2, 'i/rail-b': 2, 'i/rail-t': 2 });
    }
  });

  it('no candidates (the plain frame) and cut-tenon mortises (the tenoned stool): an empty map', () => {
    expect(looseTenonHalves(flatDocument(plainDoorFrame())).size).toBe(0);
    expect(looseTenonHalves(flatDocument(tenonStoolDocument())).size).toBe(0);
  });
});
