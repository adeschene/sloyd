import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { plainDoorFrame, plumbTable, withMortisePatch } from './looseTenonFixtures';
import { looseAgainPlan } from './looseAgain';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';
import { claimedMortises, looseOldMortises, looseTenonJoints } from './looseTenons';
import { buttJoints, type ButtJoint } from './biscuits';
import { mortiseClearance, mortisesOf } from './mortises';
import { rectTenonsOf } from './rectTenons';
import { worldParts } from './tree';
import { linksToShapes } from './linksToShapes';
import { looseAgainSharesTenon, LOOSE_AGAIN_KEPT } from './looseTenonText';
import { useStore } from '../store/store';

/*
 * Loose tenon again Task 1 (fu 901; spec §3): a joint's OLD loose mortises, by contact. Never a mortise a cut tenon claims, never
 * one of a joint whose part carries a stored rect tenon on its contacting end (C6), never a through or stepped one.
 */
const AUTO = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const planned = (): SloydDocument => {
  const doc = plainDoorFrame();
  const p = looseTenonPlan(doc, doc.boards.map((b) => b.id), AUTO);
  if (typeof p === 'string') throw new Error(p);
  return applyLooseTenons(doc, p);
};
const jointsOf = (doc: SloydDocument): ButtJoint[] => {
  const js = buttJoints(flatDocument(doc), worldParts(doc).map((b) => b.id));
  if (typeof js === 'string') throw new Error(js);
  return js;
};
const old = (doc: SloydDocument) => {
  const flat = flatDocument(doc);
  const claimed = claimedMortises(flat);
  return jointsOf(doc).map((j) => looseOldMortises(j, claimed).map((ms) => ms.map((m) => m.id)));
};

/** Mortise-and-tenon door (mortiseFit.test.ts' own): two stiles, an on-edge rail grown by a 2 × 1/4 × 1 tenon at its max end,
 *  the right stile's mortise cut by Mortise to fit (through the store, so the planners write it). */
const s = () => useStore.getState();
const handDoor = (): SloydDocument => {
  const boards = [
    createBoard({ id: 'L', name: 'Left stile', posture: 'upright', length: 30, width: 3, thickness: 0.75, position: [0, 0, 0] }),
    createBoard({ id: 'R', name: 'Right stile', posture: 'upright', length: 30, width: 3, thickness: 0.75, position: [17, 0, 0] }),
    createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 14, width: 3, thickness: 0.75, position: [3, 10, 0] }),
  ];
  useStore.setState({ doc: migrateDocument({ ...createDocument('Door'), boards }), selectedIds: [], hiddenIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
  expect(s().addRectTenon('r', 'max', { length: 1, width: 2, thickness: 0.25, widthOffset: 0, thicknessOffset: 0 })).toBeNull();
  const t = rectTenonsOf(s().doc.boards.find((b) => b.id === 'r') as Board)[0]!;
  expect(s().mortiseToFit('r', t.id)).toBeNull();
  return s().doc;
};

beforeEach(() => useStore.setState({ past: [], future: [] }));

describe('looseOldMortises (fu 901, spec §3)', () => {
  it('a planned door frame: each side of each joint holds exactly its one loose mortise (the recogniser\'s pairs)', () => {
    const doc = planned();
    const flat = flatDocument(doc);
    const pairs = new Set(looseTenonJoints(flat).flatMap((lj) => lj.pairs.map((p) => [p.ma, p.mb].sort().join('|'))));
    expect(pairs.size).toBe(4);
    const got = old(doc);
    expect(got).toHaveLength(4);
    for (const [a, b] of got) {
      expect([a.length, b.length]).toEqual([1, 1]);
      expect(pairs.has([a[0]!, b[0]!].sort().join('|'))).toBe(true);
    }
  });

  it('a pair broken by moving one half 0.1" along: still found on both sides (by contact, not by the recogniser)', () => {
    const doc = planned();
    const flat = flatDocument(doc);
    const i = flat.boards.findIndex((b) => b.name === 'Bottom rail');
    const m = mortisesOf(flat.boards[i]!)[0]!;
    const moved = withMortisePatch(flat, i, m.id, { station: m.station + 0.1 });
    const doc2: SloydDocument = { ...doc, boards: moved.boards as Board[] };
    expect(looseTenonJoints(flatDocument(doc2))).toHaveLength(3);
    expect(old(doc2).every(([a, b]) => a.length === 1 && b.length === 1)).toBe(true);
  });

  it('claimedMortises names a seated cut tenon\'s mortise; that joint is never a contact (Add tenon grows the rail into the stile)', () => {
    const doc = handDoor();
    expect(mortisesOf(doc.boards.find((b) => b.id === 'R') as Board)).toHaveLength(1);
    expect(claimedMortises(flatDocument(doc)).size).toBe(1);
    // Only the rail's plain end meets a stile as a contact; the tenoned end overlaps the right stile's box.
    expect(jointsOf(doc).map((j) => [j.a, j.b])).toEqual([['r', 'L']]);
  });

  it('C6: a joint whose part carries a stored rect tenon on its contacting end lists nothing, built or faulted', () => {
    const doc = planned();
    const tenon = rectTenonsOf(handDoor().boards.find((b) => b.id === 'r') as Board)[0]!;
    const withTenon = (t: typeof tenon): SloydDocument => ({ ...doc, boards: (doc.boards as Board[]).map((b) => (b.name === 'Bottom rail' ? { ...b, rectTenons: [{ ...t, end: 'min' as const }] } : b)) });
    for (const d of [withTenon(tenon), withTenon({ ...tenon, length: 5 })]) {
      const js = jointsOf(d);
      const got = old(d);
      const k = js.findIndex((j) => j.sides.some((x) => x.b.name === 'Bottom rail') && j.sides.some((x) => x.b.name === 'Left stile'));
      expect(k).toBeGreaterThanOrEqual(0);
      expect(got[k]).toEqual([[], []]);
      expect(got.filter((_, i) => i !== k).every(([a, b2]) => a.length === 1 && b2.length === 1)).toBe(true);
    }
  });

  it('a through or a stepped mortise in the contact is not listed', () => {
    const doc = planned();
    const flat = flatDocument(doc);
    const i = flat.boards.findIndex((b) => b.name === 'Left stile');
    const [m] = mortisesOf(flat.boards[i]!);
    const through = withMortisePatch(flat, i, m!.id, { through: true, depth: undefined });
    const d2: SloydDocument = { ...doc, boards: through.boards as Board[] };
    const ids = old(d2).flat(2);
    expect(ids).not.toContain(m!.id);
  });
});

describe('Loose tenon again keeps a Domino joint\'s size (fu 899, Dominos spec §6, C9; Review Focus 5)', () => {
  // A front apron between two legs: Front left leg – Front apron loose-tenoned with 5x30 Dominos, Front apron – Front right leg
  // shop-made. The apron's min end meets the left leg, its max end the right.
  const mixed = (): SloydDocument => {
    const doc0: SloydDocument = { ...createDocument('Mixed'), boards: plumbTable(true).filter((b) => ['FL', 'FR', 'AF'].includes(b.id)) };
    const p1 = looseTenonPlan(doc0, ['FL', 'AF'], { ...AUTO, domino: '5x30' });
    if (typeof p1 === 'string') throw new Error(p1);
    const doc1 = applyLooseTenons(doc0, p1);
    const p2 = looseTenonPlan(doc1, ['AF', 'FR'], AUTO);
    if (typeof p2 === 'string') throw new Error(p2);
    return applyLooseTenons(doc1, p2);
  };
  const marks = (doc: SloydDocument, id: string, from?: 'min' | 'max') =>
    mortisesOf(doc.boards.find((b) => b.id === id) as Board).filter((m) => from === undefined || m.from === from).map((m) => ('domino' in m ? m.domino : 'none'));
  const ids = (doc: SloydDocument) => new Set(doc.boards.flatMap((b) => mortisesOf(b as Board).map((m) => m.id)));

  it('the fixture: one 5x30 joint, one shop-made, and one marked type', () => {
    const doc = mixed();
    expect(marks(doc, 'FL')).toEqual(['5x30']);
    expect(marks(doc, 'FR')).toEqual(['none']);
    expect(marks(doc, 'AF', 'min')).toEqual(['5x30']);
    expect(marks(doc, 'AF', 'max')).toEqual(['none']);
    expect(doc.hardwareTypes.map((t) => t.domino)).toEqual(['5x30']);
  });

  it('panel shop-made: the Domino joint re-plans at 5x30, the shop-made one stays shop-made (no domino key); no new type', () => {
    const doc = mixed();
    const p = looseAgainPlan(doc, ['FL', 'FR', 'AF'], AUTO);
    if (typeof p === 'string') throw new Error(p);
    expect(p.joints).toBe(2);
    expect(p.skipped).toEqual([]);
    expect(p.newTypes).toEqual([]);
    const after = applyLooseTenons(doc, p);
    const old = ids(doc);
    for (const b of after.boards) for (const m of mortisesOf(b as Board)) expect(old.has(m.id)).toBe(false);
    expect(marks(after, 'FL')).toEqual(['5x30']);
    expect(marks(after, 'AF', 'min')).toEqual(['5x30']);
    expect(marks(after, 'FR')).toEqual(['none']);
    expect(marks(after, 'AF', 'max')).toEqual(['none']);
  });

  it('panel 6x40: the Domino joint STAYS 5x30, the shop-made one becomes 6x40 (and its type is made)', () => {
    const doc = mixed();
    const p = looseAgainPlan(doc, ['FL', 'FR', 'AF'], { ...AUTO, domino: '6x40' });
    if (typeof p === 'string') throw new Error(p);
    expect(p.joints).toBe(2);
    expect(p.skipped).toEqual([]);
    expect(p.newTypes.map((t) => [t.name, t.domino])).toEqual([['Dominos 6 × 40', '6x40']]);
    const after = applyLooseTenons(doc, p);
    expect(marks(after, 'FL')).toEqual(['5x30']);
    expect(marks(after, 'AF', 'min')).toEqual(['5x30']);
    expect(marks(after, 'FR')).toEqual(['6x40']);
    expect(marks(after, 'AF', 'max')).toEqual(['6x40']);
    expect(after.hardwareTypes.map((t) => t.domino)).toEqual(['5x30', '6x40']);
    // Sections: the Domino joint keeps the 5x30's (never `thicknessFor`'s), the shop-made one takes the 6x40's.
    const C = mortiseClearance(after.units);
    const of = (id: string, from?: 'min' | 'max') => mortisesOf(after.boards.find((b) => b.id === id) as Board).filter((m) => from === undefined || m.from === from);
    for (const m of [...of('FL'), ...of('AF', 'min')]) {
      expect(m.short).toBe(5 / 25.4);
      expect(m.long).toBe(19 / 25.4);
      expect(m.depth).toBe(15 / 25.4 + C);
    }
    for (const m of [...of('FR'), ...of('AF', 'max')]) {
      expect(m.short).toBe(6 / 25.4);
      expect(m.long).toBe(20 / 25.4);
    }
  });

  it('a LONE marked half (the leg\'s 5x30 half removed) is not a Domino joint: Again with the panel at 6x40 plans 6x40', () => {
    const doc0 = mixed();
    const doc: SloydDocument = { ...doc0, boards: doc0.boards.map((b) => (b.id === 'FL' ? (() => { const { mortises: _m, ...rest } = b as Board; return rest as Board; })() : b)) };
    expect(marks(doc, 'FL')).toEqual([]);
    expect(marks(doc, 'AF', 'min')).toEqual(['5x30']);
    const p = looseAgainPlan(doc, ['FL', 'FR', 'AF'], { ...AUTO, domino: '6x40' });
    if (typeof p === 'string') throw new Error(p);
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(2);
    const after = applyLooseTenons(doc, p);
    expect(marks(after, 'FL')).toEqual(['6x40']);
    expect(marks(after, 'AF', 'min')).toEqual(['6x40']);
    expect(marks(after, 'FR')).toEqual(['6x40']);
    expect(marks(after, 'AF', 'max')).toEqual(['6x40']);
  });
});

describe('Loose tenon again over linked parts: a cut tenon in a shared mortise (fu 941)', () => {
  it('two LINKED stiles: the outer rail\'s loose mortise in Left stile IS the mortise Rail\'s cut tenon sits in on Right stile; a typed Again keeps the joint', () => {
    const boards = [
      createBoard({ id: 'L', name: 'Left stile', posture: 'upright', length: 30, width: 3, thickness: 0.75, position: [0, 0, 0] }),
      createBoard({ id: 'R', name: 'Right stile', posture: 'upright', length: 30, width: 3, thickness: 0.75, position: [17, 0, 0] }),
      createBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 14, width: 3, thickness: 0.75, position: [3, 10, 0] }),
      createBoard({ id: 'q', name: 'Outer rail', posture: 'on-edge', length: 10, width: 3, thickness: 0.75, position: [-10, 10, 0] }),
    ];
    let doc = migrateDocument(linksToShapes({ ...createDocument('Door'), boards }, new Map([[boards[0]!, 'X'], [boards[1]!, 'X']])));
    const p = looseTenonPlan(doc, ['q', 'L'], AUTO);
    if (typeof p === 'string') throw new Error(p);
    doc = applyLooseTenons(doc, p);
    const M = mortisesOf(worldParts(doc).find((b) => b.id === 'R')!)[0]!;
    useStore.setState({ doc, selectedIds: [], hiddenIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
    expect(s().addRectTenon('r', 'max', { length: 1, width: M.long, thickness: M.short, widthOffset: 0, thicknessOffset: 0 })).toBeNull();
    doc = s().doc;
    expect([...claimedMortises(flatDocument(doc))]).toEqual([`R\u0000${M.id}`]);
    expect(looseTenonJoints(flatDocument(doc))).toHaveLength(1);

    const r = looseAgainPlan(doc, ['q', 'L', 'R'], { ...AUTO, width: 1.5 });
    if (typeof r === 'string') throw new Error(r);
    expect(r.joints).toBe(0);
    expect(r.skipped).toEqual([{ a: 'Outer rail', b: 'Left stile', reason: looseAgainSharesTenon('Right stile', 'Rail') + LOOSE_AGAIN_KEPT }]);
    // On Auto the re-plan rebuilds the mortise exactly: nothing kept, the cut tenon still seated.
    const auto = looseAgainPlan(doc, ['q', 'L', 'R'], AUTO);
    if (typeof auto === 'string') throw new Error(auto);
    expect({ joints: auto.joints, kept: auto.skipped.length }).toEqual({ joints: 1, kept: 0 });
    expect(claimedMortises(flatDocument(applyLooseTenons(doc, auto))).size).toBe(1);
  });
});
