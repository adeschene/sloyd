import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, Definition, SloydDocument } from './types';
import { applyButtBiscuits, applyRemoveBiscuits, buttAgainPlan, buttBiscuitPlan, buttJoints, removeBiscuitsPlan, type BiscuitFields, type ButtJoint } from './biscuits';
import { buttLeaning } from './biscuitText';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitSlotsOf, faceSlotPrism } from './biscuitSlots';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';
import { looseTenonJoints } from './looseTenons';
import { mortiseFaults, mortisesOf } from './mortises';
import { biscuitJoints } from './splines';
import { toWorld } from './snapPoints';
import { flatDocument, worldParts } from './tree';
import { useStore } from '../store/store';

/** Two parts end to end (fu 849): a part lengthened, a rail or a face frame's stile spliced. */
const T = 0.75;
const AUTO: BiscuitFields = { size: null, count: null };
const rail = (id: string, x: number, over: Partial<Board> = {}) => createBoard({ id, name: id.toUpperCase(), length: 20, width: 5, thickness: T, position: [x, 0, 0], ...over });
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Splice'), boards, ...over });
const all = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
const joints = (doc: SloydDocument) => { const js = buttJoints(flatDocument(doc), all(doc)); if (typeof js === 'string') throw new Error(js); return js; };
const biscuited = (doc: SloydDocument, f = AUTO) => {
  const p = buttBiscuitPlan(doc, all(doc), f);
  if (typeof p === 'string') throw new Error(p);
  return { p, after: applyButtBiscuits(doc, p) };
};
/** Each planned slot faultless, and every slot of one part the world place of one of the other's. */
function sound(after: SloydDocument, pairs: number) {
  const flat = flatDocument(after);
  for (const b of flat.boards) for (const s of biscuitSlotsOf(b)) { expect(s.face).toBe('length'); expect(biscuitSlotFaults(b, s, after.bandTypes)).toEqual([]); }
  const js = biscuitJoints(flat);
  expect(js.map((j) => j.pairs.length)).toEqual([pairs]);
  const [A, B] = [flat.boards[js[0]!.a]!, flat.boards[js[0]!.b]!];
  const mouth = (b: Board, id: string) => faceSlotPrism(b, biscuitSlotsOf(b).find((s) => s.id === id)!).mouth.map((q) => toWorld(b, { length: q[0], width: q[1], thickness: q[2] }));
  for (const x of js[0]!.pairs) for (const q of mouth(A, x.sa)) expect(Math.min(...mouth(B, x.sb).map((r) => Math.hypot(q[0]! - r[0]!, q[1]! - r[1]!, q[2]! - r[2]!)))).toBeLessThan(1e-9);
}

describe('which parts meet end to end', () => {
  it('A is the part whose whole end is in the contact, whichever comes first', () => {
    const of = (...bs: Board[]) => joints(docOf(bs)).map((j: ButtJoint) => [j.a, j.b, j.kind, j.sides[0].from, j.sides[1].from]);
    expect(of(rail('a', 0), rail('b', 20))).toEqual([['a', 'b', 'end-end', 'max', 'min']]);
    expect(of(rail('b', 20), rail('a', 0))).toEqual([['b', 'a', 'end-end', 'min', 'max']]);
    const narrow = rail('n', 20, { width: 3, position: [20, 0, 1] });
    expect(of(rail('a', 0), narrow)).toEqual([['n', 'a', 'end-end', 'min', 'max']]);
    expect(of(narrow, rail('a', 0))).toEqual([['n', 'a', 'end-end', 'min', 'max']]);
    // The run is the contact, not the wider end.
    const [n, a] = joints(docOf([rail('a', 0), narrow]))[0]!.sides;
    expect([n.r, a.r]).toEqual([[0, 3], [1, 4]]);
  });
  it('two ends that only overlap, and two a gap apart, do not', () => {
    expect(joints(docOf([rail('a', 0), rail('b', 20, { position: [20, 0, 1] })]))).toEqual([]);
    expect(joints(docOf([rail('a', 0), rail('b', 20.25)]))).toEqual([]);
  });
  it('a small block lying flat on a wide end is still no joint: only an end may be the smaller one', () => {
    const block = createBoard({ id: 'k', name: 'K', posture: 'upright', rotation: 90, length: 2, width: 2, thickness: T, position: [20, 0.5, 1] });
    const wide = rail('a', 0, { thickness: 3 });
    expect(joints(docOf([wide, block]))).toEqual([]);
    expect(joints(docOf([wide, { ...block, length: 6, width: 8, position: [20, -1, -1] }])).map((j) => j.kind)).toEqual(['end-face']); // the control
  });
  it('a leaning part refuses, as in any offered joint', () => {
    const up = (id: string, y: number, over: Partial<Board> = {}) => createBoard({ id, name: id.toUpperCase(), posture: 'upright', length: 20, width: 5, thickness: T, position: [0, y, 0], ...over });
    expect(joints(docOf([up('a', 0), up('b', 20)])).map((j) => j.kind)).toEqual(['end-end']);
    expect(buttBiscuitPlan(docOf([up('a', 0), up('b', 20, { lean: { x: 0.1, z: 0, face: 'width' } })]), ['a', 'b'], AUTO)).toBe(buttLeaning('B'));
  });
});

describe('Biscuit the joints, end to end', () => {
  it('one biscuit in 5", two in 12", in one place on both parts; a narrower part too', () => {
    const one = biscuited(docOf([rail('a', 0), rail('b', 20)]));
    expect([one.p.joints, one.p.skipped]).toEqual([1, []]);
    sound(one.after, 1);
    sound(biscuited(docOf([rail('a', 0, { width: 12 }), rail('b', 20, { width: 12 })])).after, 2);
    sound(biscuited(docOf([rail('a', 0), rail('n', 20, { width: 3, position: [20, 0, 1] })])).after, 1);
    expect(biscuited(docOf([rail('a', 0, { width: 2 }), rail('b', 20, { width: 2 })])).p).toMatchObject({ joints: 0, skipped: [{ a: 'A', b: 'B' }] });
  });
  it('one part turned about, and in a mirrored copy', () => {
    sound(biscuited(docOf([rail('a', 0), rail('b', 20, { rotation: 180 })])).after, 1);
    const def: Definition = { id: 'd', boards: [rail('a', 0), rail('b', 20)], instances: [], hardware: [] };
    const { p, after } = biscuited(docOf([], { definitions: [def], instances: [{ id: 'i', name: 'I', definition: 'd', position: [0, 0, 0], rotation: 90, mirrored: true }] }));
    expect(p.joints).toBe(1);
    sound(after, 1);
  });
  it('two linked parts, one turned about, take one set of slots; both the same way round, they cannot', () => {
    for (const width of [5, 12]) {
      useStore.setState({ doc: docOf([rail('a', 0, { width }), rail('b', 20, { width, rotation: 180 })]), past: [], future: [], selectedIds: [] });
      useStore.getState().linkBoards(['a', 'b']);
      const { p, after } = biscuited(useStore.getState().doc);
      expect(p.joints).toBe(1);
      sound(after, width === 5 ? 1 : 2);
      const [a, b] = worldParts(after);
      expect(a!.shape).toBeDefined();
      expect(b!.shape).toBe(a!.shape);
    }
    useStore.setState({ doc: docOf([rail('a', 0), rail('b', 20)]), past: [], future: [], selectedIds: [] });
    useStore.getState().linkBoards(['a', 'b']);
    expect(buttBiscuitPlan(useStore.getState().doc, ['a', 'b'], AUTO)).toMatch(/linked/);
  });
  it('Again lays it out afresh and Remove takes both halves', () => {
    const { after } = biscuited(docOf([rail('a', 0, { width: 12 }), rail('b', 20, { width: 12 })]));
    const again = buttAgainPlan(after, ['a', 'b'], { size: '10', count: 1 });
    if (typeof again === 'string') throw new Error(again);
    const redone = applyButtBiscuits(after, again);
    sound(redone, 1);
    const gone = removeBiscuitsPlan(redone, ['a', 'b'], 'face');
    if (typeof gone === 'string') throw new Error(gone);
    expect(applyRemoveBiscuits(redone, gone).boards.map((b) => biscuitSlotsOf(b as Board))).toEqual([[], []]);
  });
  it('a second run leaves the joint alone', () => {
    const { after } = biscuited(docOf([rail('a', 0), rail('b', 20)]));
    expect(biscuited(after).p).toMatchObject({ joints: 0, skipped: [{ a: 'A', b: 'B' }] });
  });
});

describe('Loose tenon the joints, end to end', () => {
  for (const domino of [null, '8x50'] as const) it(domino ? 'with Dominos' : 'shop-made', () => {
    const doc = docOf([rail('a', 0), rail('b', 20)]);
    const p = looseTenonPlan(doc, ['a', 'b'], { thickness: null, width: null, depth: null, count: null, rows: null, domino, material: null, ends: null });
    if (typeof p === 'string') throw new Error(p);
    expect([p.joints, p.skipped]).toEqual([1, []]);
    const after = applyLooseTenons(doc, p);
    const flat = flatDocument(after);
    for (const b of flat.boards) for (const m of mortisesOf(b)) { expect(m.face).toBe('length'); expect(mortiseFaults(b, m, after.bandTypes)).toEqual([]); }
    expect(looseTenonJoints(flat)).toHaveLength(1);
  });
});
