import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { BiscuitSlot, Board, Definition, MiterSlot, SloydDocument } from './types';
import { biscuitSlotsOf, withBiscuitSlots } from './biscuitSlots';
import { centredBiscuitSlot } from './biscuitFixtures';
import { linksToShapes } from './linksToShapes';
import { rail, stile } from './splineFixtures';
import { flatDocument, worldParts } from './tree';
import {
  applyButtBiscuits, biscuitCorners, biscuitPlan, buttBiscuitPlan, buttJoints, faceSlotsInContact, sharedOutsideSelection,
  type BiscuitFields, type BiscuitPlan, type ButtPlan, type PlanScope,
} from './biscuits';
import { BISCUIT_AGAIN_MIXED, biscuitAlreadySplined, buttAlreadyBiscuited } from './biscuitText';

/*
 * Biscuit again Task 1 (spec §3, §4 step 3, C7, C9): the planners' optional scope, the contact predicate, the shared-storage check.
 */

const T = 0.75;
const AUTO: BiscuitFields = { size: null, count: null };
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Restrict'), boards, ...over });
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
const same = (sides: readonly string[], a: string, b: string) => sides.length === 2 && sides.includes(a) && sides.includes(b);

// `biscuits.butt.test.ts`' carcase: a bottom, two upright sides, a top.
const side = (id: string, name: string, x: number) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
const flatP = (id: string, name: string, y: number) => createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, y, 0] });
const carcase = () => [flatP('B', 'Bottom', 0), side('L', 'Left', 0), side('R', 'Right', 36 - T), flatP('T', 'Top', 30 + T)];
// `biscuits.faceFrame.test.ts`' pair: a rail `w` wide on edge, its end on a 1 1/2" stile's edge.
const pair = (w: number) => docOf([
  createBoard({ id: 'S', name: 'Left stile', length: 30, width: 1.5, thickness: T, posture: 'upright', position: [0, 0, 0] }),
  createBoard({ id: 'R', name: 'Top rail', length: 20, width: w, thickness: T, posture: 'on-edge', position: [1.5, 30 - w, 0] }),
]);
// The biscuit frame's four parts, unslotted (width 2: a #10 fits).
const frame = () => [stile('L', 'Left', 0, -1, { width: 2 }), stile('R', 'Right', 10, 1, { width: 2 }), rail('T', 'Top', true, { width: 2 }), rail('B', 'Bottom', false, { width: 2 })];
const FRAME = ['L', 'R', 'T', 'B'];

function butt(doc: SloydDocument, f: BiscuitFields = AUTO, ids = ALL(doc), scope?: PlanScope): ButtPlan {
  const p = buttBiscuitPlan(doc, ids, f, scope);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
function miter(doc: SloydDocument, f: BiscuitFields = AUTO, ids = FRAME, scope?: PlanScope): BiscuitPlan {
  const p = biscuitPlan(doc, ids, f, scope);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
}
/** A plan with every minted id replaced by its order of first appearance (`nextId` embeds the clock). */
function normal(x: unknown): string {
  const ids = new Map<string, string>();
  return JSON.stringify(x, (k, v) => {
    if (v instanceof Map) return [...v];
    if (k === 'id' && typeof v === 'string' && v.startsWith('id_')) {
      if (!ids.has(v)) ids.set(v, `#${ids.size}`);
      return ids.get(v);
    }
    return v;
  });
}
/** The bottom with the Left joint biscuited (the plan over [B, L] applied). */
const leftBiscuited = () => {
  const doc = docOf(carcase());
  return applyButtBiscuits(doc, butt(doc, AUTO, ['B', 'L']));
};

describe('buttBiscuitPlan with a scope (spec §4 step 3)', () => {
  it('only picking the NEVER-biscuited joint: it is planned and the biscuited one is not looked at', () => {
    const doc = leftBiscuited();
    const ids = ['B', 'L', 'R'];
    const all = butt(doc, AUTO, ids);
    expect(all.skipped).toEqual([{ a: 'Left', b: 'Bottom', reason: buttAlreadyBiscuited }]);
    const p = butt(doc, AUTO, ids, { only: (s) => same(s, 'B', 'R') });
    expect(p.skipped).toEqual([]);
    expect(p.joints).toBe(1);
    expect([...p.parts.keys()].sort()).toEqual(['B', 'R']);
  });

  it('only picking the biscuited joint: it alone is judged (skipped as already biscuited), the other is not planned', () => {
    const doc = leftBiscuited();
    const p = butt(doc, AUTO, ['B', 'L', 'R'], { only: (s) => same(s, 'B', 'L') });
    expect(p.skipped).toEqual([{ a: 'Left', b: 'Bottom', reason: buttAlreadyBiscuited }]);
    expect(p.joints).toBe(0);
    expect(p.parts.size).toBe(0);
  });

  it('the sides passed to only are the joint\'s two world ids in the finder\'s order (a, b)', () => {
    const doc = docOf(carcase());
    const seen: string[][] = [];
    butt(doc, AUTO, ALL(doc), { only: (s) => { seen.push([...s]); return true; } });
    const joints = buttJoints(flatDocument(doc), ALL(doc));
    if (typeof joints === 'string') throw new Error(joints);
    expect(seen).toEqual(joints.map((j) => [j.a, j.b]));
  });

  it('only leaving nothing refuses as no joint', () => {
    const doc = docOf(carcase());
    const p = buttBiscuitPlan(doc, ALL(doc), AUTO, { only: () => false });
    expect(typeof p).toBe('string');
    expect(p).toBe(buttBiscuitPlan(doc, [], AUTO));
  });

  it('sizeFor FF plans FF while the Size is Auto (which skips the 1 1/2" rail), and FF too narrow gets no Size tail', () => {
    const doc = pair(1.5);
    expect(butt(doc, AUTO, ['S', 'R']).joints).toBe(0);
    const p = butt(doc, AUTO, ['S', 'R'], { only: () => true, sizeFor: () => 'FF' });
    expect(p.joints).toBe(1);
    expect(p.sizes).toEqual(['FF']);
    expect(biscuitSlotsOf(p.parts.get('S')!).map((s) => s.biscuit)).toEqual(['FF']);
    // A 1 1/4" rail: FF does not fit; a typed (kept) size names no "pick FF or H9" tail.
    const q = butt(pair(1.25), AUTO, ['S', 'R'], { only: () => true, sizeFor: () => 'FF' });
    expect(q.joints).toBe(0);
    expect(q.skipped).toHaveLength(1);
    expect(q.skipped[0]!.reason).not.toContain('pick FF or H9');
  });

  it('sizeFor null falls back to the typed Size', () => {
    const p = butt(pair(1.5), { size: 'FF', count: null }, ['S', 'R'], { only: () => true, sizeFor: () => null });
    expect(p.sizes).toEqual(['FF']);
  });

  it('without a scope (or with an all-true one) the plan is today\'s', () => {
    for (const doc of [docOf(carcase()), leftBiscuited(), pair(1.5), pair(2.5)]) {
      const ids = ALL(doc);
      expect(normal(butt(doc, AUTO, ids, { only: () => true }))).toBe(normal(butt(doc, AUTO, ids)));
      expect(normal(butt(doc, AUTO, ids, { only: () => true, sizeFor: () => null }))).toBe(normal(butt(doc, AUTO, ids)));
    }
  });
});

describe('biscuitPlan with a scope (spec §4 step 3, step 4)', () => {
  // A spline (non-biscuit) slot on Left's max end: today the whole action refuses.
  const splined = () => {
    const parts = frame();
    const L = parts[0]!;
    const { biscuit: _b, ...plain } = centredBiscuitSlot(L, 's1', 'max', '10');
    parts[0] = { ...L, miterSlots: [plain as MiterSlot] };
    return docOf(parts);
  };
  const cornerAt = (doc: SloydDocument, id: string, end: 'min' | 'max') => {
    const cs = biscuitCorners(flatDocument(doc), FRAME);
    if (typeof cs === 'string') throw new Error(cs);
    const c = cs.find((x) => x.sides.some((s) => s.b.id === id && s.end === end))!;
    return c.sides.map((s) => s.b.id);
  };

  it('only picking the plain corners: no refusal for the splined one', () => {
    const doc = splined();
    expect(biscuitPlan(doc, FRAME, AUTO)).toBe(biscuitAlreadySplined('Left', 'max'));
    const [a, b] = cornerAt(doc, 'L', 'max');
    const p = miter(doc, AUTO, FRAME, { only: (s) => !same(s, a!, b!) });
    expect(p.corners).toBe(3);
    expect(biscuitSlotsOf(p.parts.get('L')!)).toEqual([]);
    const Lslots = p.parts.get('L')!.miterSlots ?? [];
    expect(Lslots.filter((x) => x.biscuit !== undefined).map((x) => x.end)).toEqual(['min']);
  });

  it('only picking the splined corner still refuses as today', () => {
    const doc = splined();
    const [a, b] = cornerAt(doc, 'L', 'max');
    expect(biscuitPlan(doc, FRAME, AUTO, { only: (s) => same(s, a!, b!) })).toBe(biscuitAlreadySplined('Left', 'max'));
  });

  it('sizeFor: one agreed size replaces Auto; disagreeing sizes refuse as mixed', () => {
    const doc = docOf(frame());
    expect(miter(doc).size).toBe('10');
    const p = miter(doc, AUTO, FRAME, { only: () => true, sizeFor: () => '0' });
    expect(p.size).toBe('0');
    expect(p.corners).toBe(4);
    const [a, b] = cornerAt(doc, 'L', 'max');
    expect(biscuitPlan(doc, FRAME, AUTO, { only: () => true, sizeFor: (s) => (same(s, a!, b!) ? '0' : '10') })).toBe(BISCUIT_AGAIN_MIXED);
    // The mixed test reads only the KEPT corners: the odd one filtered out, the rest agree.
    expect(miter(doc, AUTO, FRAME, { only: (s) => !same(s, a!, b!), sizeFor: (s) => (same(s, a!, b!) ? '0' : '10') }).corners).toBe(3);
  });

  it('without a scope (or with an all-true one) the plan and the refusals are today\'s', () => {
    const doc = docOf(frame());
    expect(normal(miter(doc, AUTO, FRAME, { only: () => true }))).toBe(normal(miter(doc)));
    expect(normal(miter(doc, { size: '0', count: 1 }, FRAME, { only: () => true, sizeFor: () => null }))).toBe(normal(miter(doc, { size: '0', count: 1 })));
    expect(biscuitPlan(splined(), FRAME, AUTO, { only: () => true })).toBe(biscuitPlan(splined(), FRAME, AUTO));
  });
});

describe('faceSlotsInContact (spec §3)', () => {
  it('returns exactly the face slots inside the side\'s contact rectangle, not the ones beside it', () => {
    const one = leftBiscuited();
    const two = applyButtBiscuits(one, butt(one, AUTO, ['B', 'R']));
    const leftIds = biscuitSlotsOf(worldParts(one).find((b) => b.id === 'B')!).map((s) => s.id);
    const allIds = biscuitSlotsOf(worldParts(two).find((b) => b.id === 'B')!).map((s) => s.id);
    const rightIds = allIds.filter((id) => !leftIds.includes(id));
    expect(leftIds.length).toBeGreaterThan(0);
    expect(rightIds.length).toBeGreaterThan(0);
    const joints = buttJoints(flatDocument(two), ['B', 'L', 'R']);
    if (typeof joints === 'string') throw new Error(joints);
    const onB = (a: string) => joints.find((j) => same([j.a, j.b], 'B', a))!.sides.find((s) => s.b.id === 'B')!;
    const ids = (xs: readonly BiscuitSlot[]) => xs.map((s) => s.id).sort();
    expect(ids(faceSlotsInContact(onB('L')))).toEqual([...leftIds].sort());
    expect(ids(faceSlotsInContact(onB('R')))).toEqual([...rightIds].sort());
    // The side parts' own slots are on their end faces, each inside its own contact.
    const onL = joints.find((j) => same([j.a, j.b], 'B', 'L'))!.sides.find((s) => s.b.id === 'L')!;
    expect(ids(faceSlotsInContact(onL))).toEqual(ids(biscuitSlotsOf(worldParts(two).find((b) => b.id === 'L')!)));
  });

  it('a slot at the same station on the OPPOSITE face is not in the contact', () => {
    const one = leftBiscuited();
    const B = one.boards.find((b) => b.id === 'B')! as Board;
    const s = biscuitSlotsOf(B)[0]!;
    const opposite: BiscuitSlot = { ...s, id: 'opp', from: s.from === 'min' ? 'max' : 'min' };
    const doc: SloydDocument = { ...one, boards: one.boards.map((b) => (b.id === 'B' ? withBiscuitSlots(B, [...biscuitSlotsOf(B), opposite]) : b)) };
    const joints = buttJoints(flatDocument(doc), ['B', 'L']);
    if (typeof joints === 'string') throw new Error(joints);
    const onB = joints[0]!.sides.find((x) => x.b.id === 'B')!;
    expect(faceSlotsInContact(onB).map((x) => x.id)).not.toContain('opp');
    expect(faceSlotsInContact(onB).length).toBe(biscuitSlotsOf(B).length);
  });
});

describe('sharedOutsideSelection (spec §4 "Shared storage", C9)', () => {
  const linked = () => {
    const a = createBoard({ id: 'a', name: 'Shelf A', length: 20, width: 8, thickness: T, position: [0, 0, 0] });
    const b = createBoard({ id: 'b', name: 'Shelf B', length: 20, width: 8, thickness: T, position: [0, 10, 0] });
    const c = createBoard({ id: 'c', name: 'Other', length: 12, width: 4, thickness: T, position: [30, 0, 0] });
    const raw = docOf([a, b, c]);
    const doc = migrateDocument(linksToShapes(raw, new Map([[raw.boards[0]!, 'L'], [raw.boards[1]!, 'L']])));
    expect(doc.shapes).toHaveLength(1);
    return doc;
  };

  it('a Shape of two users, one selected: names the other', () => {
    expect(sharedOutsideSelection(linked(), ['a'], ['a', 'c'])).toEqual({ part: 'Shelf A', other: 'Shelf B' });
  });
  it('a Shape of two users, both selected: null; an unshared part: null', () => {
    expect(sharedOutsideSelection(linked(), ['a'], ['a', 'b'])).toBeNull();
    expect(sharedOutsideSelection(linked(), ['c'], ['c'])).toBeNull();
    expect(sharedOutsideSelection(linked(), [], [])).toBeNull();
  });

  it('a definition placed twice, one copy selected: names the other copy (path names)', () => {
    const d: Definition = { id: 'd', boards: [createBoard({ id: 'p', name: 'Rail', length: 20, width: 2, thickness: T, position: [0, 0, 0] })], instances: [], hardware: [] };
    const inst = (id: string, x: number) => ({ id, name: `Case ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const });
    const doc = docOf([], { definitions: [d], instances: [inst('i1', 0), inst('i2', 50)] });
    const [w1, w2] = worldParts(doc).map((b) => b.id);
    const names = new Map(flatDocument(doc).boards.map((b) => [b.id, b.name]));
    expect(names.get(w1!)).not.toBe(names.get(w2!));
    expect(sharedOutsideSelection(doc, [w1!], [w1!])).toEqual({ part: names.get(w1!), other: names.get(w2!) });
    expect(sharedOutsideSelection(doc, [w1!], [w1!, w2!])).toBeNull();
  });
});
