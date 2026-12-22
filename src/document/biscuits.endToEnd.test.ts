import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, Definition, SloydDocument } from './types';
import { applyButtBiscuits, applyRemoveBiscuits, buttAgainPlan, buttBiscuitPlan, buttJoints, removeBiscuitsPlan, type BiscuitFields, type ButtJoint } from './biscuits';
import { buttLeaning } from './biscuitText';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitSlotsOf, faceSlotPrism } from './biscuitSlots';
import { applyLooseTenons, looseTenonPlan } from './looseTenonPlan';
import { looseTenonJoints } from './looseTenons';
import { looseOpenLinkedEnd } from './looseTenonText';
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

describe('beside other joints, a splice never stops the rest', () => {
  const T2 = 0.75;
  const side = (id: string, x: number) => createBoard({ id, name: id, length: 30, width: 11.25, thickness: T2, posture: 'upright', rotation: 90, position: [x, T2, 40] });
  const flat = (id: string, y: number) => createBoard({ id, name: id, length: 36, width: 11.25, thickness: T2, position: [0, y, 40] });
  const carcase = () => [flat('Bottom', 0), side('Left', 0), side('Right', 36 - T2), flat('Top', 30 + T2)];
  const LOOSE = { thickness: null, width: null, depth: null, count: null, rows: null, domino: null, material: null, ends: null };
  const linked = (boards: Board[]) => {
    useStore.setState({ doc: docOf(boards), past: [], future: [], selectedIds: [] });
    useStore.getState().linkBoards(['a', 'b']);
    return useStore.getState().doc;
  };
  const both = (doc: SloydDocument) => {
    const b = buttBiscuitPlan(doc, all(doc), AUTO), l = looseTenonPlan(doc, all(doc), LOOSE);
    if (typeof b === 'string' || typeof l === 'string') throw new Error(`refused: ${String(b)} / ${String(l)}`);
    return { b, l, ends: worldParts(applyLooseTenons(doc, l)).filter((x) => x.id === 'a' || x.id === 'b').map((x) => mortisesOf(x).map((m) => m.from)) };
  };
  it('two linked parts the same way round are skipped and named, and no mortise is left open', () => {
    const { b, l, ends } = both(linked([...carcase(), rail('a', 0), rail('b', 20)]));
    expect([b.joints, l.joints]).toEqual([4, 4]);
    expect(b.skipped).toEqual([{ a: 'A', b: 'B', reason: 'A, B are linked, but their joints would give them different biscuit slots — unlink them first' }]);
    expect(b.skippedIds).toEqual([['a', 'b']]);
    expect(l.skipped).toEqual([{ a: 'A', b: 'B', reason: looseOpenLinkedEnd('A', 'B') }]);
    expect(l.skippedIds).toEqual([['a', 'b']]);
    expect(ends).toEqual([[], []]);
  });
  it('a linked mate that meets nothing likewise; one turned about is joined with the rest', () => {
    const away = both(linked([...carcase(), rail('a', 0), rail('b', 0, { position: [0, 0, 20] }), rail('c', 20)]));
    expect([away.b.joints, away.l.joints, away.b.skipped.length, away.l.skipped.length, away.ends]).toEqual([4, 4, 1, 1, [[], []]]);
    const turned = both(linked([...carcase(), rail('a', 0), rail('b', 20, { rotation: 180 })]));
    expect([turned.b.joints, turned.l.joints, turned.ends]).toEqual([5, 5, [['max'], ['max']]]);
  });
  it('alone, the linked pair is refused by biscuits and skipped by loose tenons', () => {
    const doc = linked([rail('a', 0), rail('b', 20)]);
    expect(buttBiscuitPlan(doc, ['a', 'b'], AUTO)).toMatch(/linked/);
    expect(looseTenonPlan(doc, ['a', 'b'], LOOSE)).toMatchObject({ joints: 0, skipped: [{ reason: looseOpenLinkedEnd('A', 'B') }] });
  });
  it('a mate in a mirrored assembly meets it with the same stored end', () => {
    const doc = linked([rail('a', 0), rail('b', 40)]);
    const { position: _p, ...b } = doc.boards.find((x) => x.id === 'b')!;
    const mirrored: SloydDocument = { ...doc, boards: doc.boards.filter((x) => x.id === 'a'),
      definitions: [{ id: 'd', boards: [{ ...b, position: [0, 0, 0] }], instances: [], hardware: [] } as Definition],
      instances: [{ id: 'i', name: 'I', definition: 'd', position: [40, 0, 0], rotation: 0, mirrored: true }] };
    const l = looseTenonPlan(mirrored, all(mirrored), LOOSE);
    if (typeof l === 'string') throw new Error(l);
    expect([l.joints, l.skipped]).toEqual([1, []]);
    expect(worldParts(applyLooseTenons(mirrored, l)).map((x) => mortisesOf(x).map((m) => m.from))).toEqual([['max'], ['min']]); // one stored end, seen mirrored
  });
  it('a leaning part at a splice says nothing while other joints are offered', () => {
    const up = (id: string, y: number, over: Partial<Board> = {}) => createBoard({ id, name: id, posture: 'upright', length: 20, width: 5, thickness: T, position: [60, y, 0], ...over });
    const { b, l } = both(docOf([...carcase(), up('p', 0), up('q', 20, { lean: { x: 0.1, z: 0, face: 'width' } })]));
    expect([b.joints, b.skipped, l.joints, l.skipped]).toEqual([4, [], 4, []]);
  });
  it('a refusal of the other joints stays theirs', () => {
    const doc = docOf([...carcase(), rail('a', 0), rail('b', 20)]);
    expect(buttBiscuitPlan(doc, all(doc), { size: null, count: 0 })).toMatch(/^Count is/);
    // Both sets refuse: a and b's splice, and c, whose linked mate meets no post. What is left to fix is c's.
    const post = createBoard({ id: 'post', name: 'Post', posture: 'upright', length: 20, width: 5, thickness: 3, rotation: 90, position: [80, 0, 0] });
    useStore.setState({ doc: docOf([rail('a', 0), rail('b', 20), rail('c', 60, { length: 20 }), rail('d', 60, { position: [60, 0, 30] }), post]), past: [], future: [], selectedIds: [] });
    useStore.getState().linkBoards(['a', 'b']);
    useStore.getState().linkBoards(['c', 'd']);
    const two = useStore.getState().doc;
    expect(joints(two).map((j) => j.kind).sort()).toEqual(['end-end', 'end-face']);
    expect(buttBiscuitPlan(two, all(two), AUTO)).toMatch(/^C, D are linked/);
  });
  it('an edge joint does not stand in for an end one', () => {
    const beside = [0, 20].flatMap((x) => [-5, 5].map((z) => rail(`n${x}${z}`, x, { length: 18, position: [x + 1, 0, z] })));
    const { l, ends } = both(linked([rail('a', 0), rail('b', 20), ...beside]));
    expect([l.joints, l.skipped]).toEqual([4, [{ a: 'A', b: 'B', reason: looseOpenLinkedEnd('A', 'B') }]]);
    expect(ends[0]).toHaveLength(ends[1]!.length);
  });
});
