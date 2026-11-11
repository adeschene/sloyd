import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, Definition, HoleRow, MiterSlot, SloydDocument } from './types';
import { biscuitSlotsOf } from './biscuitSlots';
import { biscuitFrame, centredBiscuitSlot } from './biscuitFixtures';
import { linksToShapes } from './linksToShapes';
import { miterSlotsOf } from './miterSlots';
import { isBiscuitSlot } from './biscuitModel';
import { biscuitJoints } from './splines';
import { flatDocument, worldParts } from './tree';
import { applyButtBiscuits, buttBiscuitPlan, applyRemoveBiscuits, removableBiscuitCount, removeBiscuitsPlan, type BiscuitFields } from './biscuits';
import { BISCUIT_REMOVE_NOTHING, biscuitAgainLinked } from './biscuitText';

/*
 * Remove biscuits (Biscuit again spec §5, C4, C5, C8, C9): the selected parts' biscuit slots of one kind plus each one's recognised
 * partner, no finder, marked types kept. Expectations are slot ids and counts read off the fixtures, never the planner's output.
 */

const T = 0.75;
const AUTO: BiscuitFields = { size: null, count: null };
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Remove'), boards, ...over });
const ALL = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
const faceIds = (b: Board) => biscuitSlotsOf(b).map((s) => s.id);
const miterBiscuitIds = (b: Board) => miterSlotsOf(b).filter(isBiscuitSlot).map((s) => s.id);
const setBoard = (doc: SloydDocument, id: string, o: Partial<Board>): SloydDocument =>
  ({ ...doc, boards: doc.boards.map((b) => (b.id === id ? { ...b, ...o } : b)) });
function remove(doc: SloydDocument, ids: string[], kind: 'miter' | 'face') {
  const p = removeBiscuitsPlan(doc, ids, kind);
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  // The panels' count-only path (final review, item 1): the same walk, so the same number, with no slot list written.
  expect(removableBiscuitCount(doc, ids, kind)).toBe(p.slots);
  return p;
}
/** The refusal, asserting the document is untouched. */
function refusal(doc: SloydDocument, run: () => unknown): unknown {
  const before = JSON.stringify(doc);
  const r = run();
  expect(JSON.stringify(doc)).toBe(before);
  return r;
}
/** A Remove refusal on both paths: the plan's sentence, and the count-only path's null. */
function refused(doc: SloydDocument, ids: string[], kind: 'miter' | 'face'): unknown {
  expect(removableBiscuitCount(doc, ids, kind)).toBeNull();
  return refusal(doc, () => removeBiscuitsPlan(doc, ids, kind));
}

const side = (id: string, name: string, x: number, d: number) =>
  createBoard({ id, name, length: 30, width: d, thickness: T, posture: 'upright', rotation: 90, position: [x, T, 0] });
const flatP = (id: string, name: string, y: number, d: number, len = 36, x = 0) =>
  createBoard({ id, name, length: len, width: d, thickness: T, position: [x, y, 0] });
const carcase = (d: number) => [flatP('B', 'Bottom', 0, d), side('L', 'Left', 0, d), side('R', 'Right', 36 - T, d), flatP('T', 'Top', 30 + T, d)];
const biscuitedCarcase = () => {
  const doc = docOf(carcase(11.25));
  const p = buttBiscuitPlan(doc, ALL(doc), AUTO);
  if (typeof p === 'string') throw new Error(p);
  return applyButtBiscuits(doc, p);
};
const FRAME = ['L', 'R', 'T', 'B'];

describe('Remove biscuits, face slots (spec §5)', () => {
  it('one side selected: its slots and every partner slot go; the marked type, the other joints\' slots, a bore stay', () => {
    const bore: HoleRow = { id: 'h', face: 'width', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: T / 2 };
    const doc = setBoard(biscuitedCarcase(), 'L', { holes: [bore] });
    const before = Object.fromEntries(ALL(doc).map((id) => [id, faceIds(part(doc, id))]));
    for (const id of ALL(doc)) expect(before[id]!.length).toBeGreaterThan(0);
    const pairs = biscuitJoints(flatDocument(doc)).filter((j) => flatDocument(doc).boards[j.a]!.id === 'L' || flatDocument(doc).boards[j.b]!.id === 'L');
    expect(pairs.length).toBe(2);
    const p = remove(doc, ['L'], 'face');
    const after = applyRemoveBiscuits(doc, p);
    expect(faceIds(part(after, 'L'))).toEqual([]);
    // B and T each lose exactly the slots paired with L's; they keep their slots toward R.
    const lSlots = before.L!.length;
    expect(p.slots).toBe(lSlots * 2);
    expect(faceIds(part(after, 'B')).length).toBe(before.B!.length - lSlots / 2);
    expect(faceIds(part(after, 'T')).length).toBe(before.T!.length - lSlots / 2);
    expect(faceIds(part(after, 'R'))).toEqual(before.R);
    expect(part(after, 'L').holes).toEqual([bore]);
    expect(after.hardwareTypes).toEqual(doc.hardwareTypes);
    expect(after.hardwareTypes.some((t) => t.biscuit !== undefined)).toBe(true);
  });

  it('every part selected removes every face slot; nothing left to recognise', () => {
    const doc = biscuitedCarcase();
    const after = applyRemoveBiscuits(doc, remove(doc, ALL(doc), 'face'));
    for (const id of ALL(doc)) expect(part(after, id).biscuitSlots).toBeUndefined();
    expect(biscuitJoints(flatDocument(after))).toEqual([]);
  });

  it('an unpaired slot on a selected part is removed; the part\'s paired ones too', () => {
    const doc0 = biscuitedCarcase();
    const stray = { ...biscuitSlotsOf(part(doc0, 'B'))[0]!, id: 'stray', station: 30 };
    const doc = setBoard(doc0, 'B', { biscuitSlots: [...biscuitSlotsOf(part(doc0, 'B')), stray] });
    expect(biscuitJoints(flatDocument(doc)).flatMap((j) => j.pairs).length).toBeGreaterThan(0);
    const after = applyRemoveBiscuits(doc, remove(doc, ['B'], 'face'));
    expect(faceIds(part(after, 'B'))).toEqual([]);
  });

  it('kind face leaves miter biscuit slots alone', () => {
    const doc = docOf([...biscuitFrame('10')]);
    expect(refused(doc, FRAME, 'face')).toBe(BISCUIT_REMOVE_NOTHING);
  });
});

describe('Remove biscuits, miter slots (spec §5)', () => {
  it('all biscuit miter slots of the selected parts and partners go; a spline slot on another end stays', () => {
    const parts = biscuitFrame('10');
    const L = parts[0]!;
    const { biscuit: _b, ...plain } = centredBiscuitSlot(L, 'sp', 'max', '10');
    // L's max end holds a spline slot instead of its biscuit slot.
    parts[0] = { ...L, miterSlots: [...miterSlotsOf(L).filter((x) => x.end !== 'max'), plain as MiterSlot] };
    const doc = docOf(parts);
    const p = remove(doc, ['L', 'R'], 'miter');
    const after = applyRemoveBiscuits(doc, p);
    expect(miterSlotsOf(part(after, 'L')).map((s) => s.id)).toEqual(['sp']);
    expect(miterBiscuitIds(part(after, 'R'))).toEqual([]);
    // The corner at L's max end is spline + biscuit, no biscuit pair: the unselected T's slot there is unpaired and stays (one slot).
    const left = FRAME.flatMap((id) => miterBiscuitIds(part(after, id)).map((s) => `${id}/${s}`));
    expect(left).toEqual(['T/kmin']);
    expect(p.slots).toBe(6); // 8 slots, L's max is a spline (not biscuit), T's partner-less one stays
    expect(after.hardwareTypes).toEqual(doc.hardwareTypes);
  });

  it('a partner on an unselected part goes, the unselected part\'s other end stays when its pair is not with a selected part', () => {
    const doc = docOf(biscuitFrame('10'));
    const n0 = FRAME.reduce((n, id) => n + miterBiscuitIds(part(doc, id)).length, 0);
    expect(n0).toBe(8);
    const p = remove(doc, ['L'], 'miter');
    expect(p.slots).toBe(4);
    const after = applyRemoveBiscuits(doc, p);
    expect(miterBiscuitIds(part(after, 'L'))).toEqual([]);
    expect(FRAME.reduce((n, id) => n + miterBiscuitIds(part(after, id)).length, 0)).toBe(4);
    expect(miterBiscuitIds(part(after, 'R')).length).toBe(2);
  });

  it('a leaning part\'s biscuit slot is removable (no finder runs)', () => {
    const doc0 = docOf(biscuitFrame('10'));
    const doc = setBoard(doc0, 'L', { lean: { x: 0.1, z: 0, face: 'width' } });
    const after = applyRemoveBiscuits(doc, remove(doc, ['L'], 'miter'));
    expect(miterBiscuitIds(part(after, 'L'))).toEqual([]);
  });

  it('an unpaired biscuit slot on a selected part is removed', () => {
    const parts = biscuitFrame('10');
    const doc = docOf([parts[0]!]);
    expect(biscuitJoints(flatDocument(doc))).toEqual([]);
    const p = remove(doc, ['L'], 'miter');
    expect(p.slots).toBe(2);
    expect(miterSlotsOf(part(applyRemoveBiscuits(doc, p), 'L'))).toEqual([]);
  });

  it('nothing biscuited refuses with the copy; the document is untouched', () => {
    const doc = docOf(biscuitFrame('10').map((b) => { const { miterSlots: _m, ...rest } = b; return rest as Board; }));
    expect(refused(doc, FRAME, 'miter')).toBe(BISCUIT_REMOVE_NOTHING);
    expect(BISCUIT_REMOVE_NOTHING).toBe('Nothing to remove: none of these parts has biscuit slots.');
  });
});

describe('Remove biscuits, shared storage (C9) and mirrors', () => {
  it('a Shape user whose sharer is not selected refuses naming it; selecting both removes', () => {
    const parts = biscuitFrame('10');
    const spare: Board = { ...parts[2]!, id: 'X', name: 'Spare', position: [40, 40, 0] };
    const raw = docOf([...parts, spare]);
    const doc = migrateDocument(linksToShapes(raw, new Map([[raw.boards[2]!, 'K'], [raw.boards[4]!, 'K']])));
    expect(doc.shapes).toHaveLength(1);
    expect(refused(doc, FRAME, 'miter')).toBe(biscuitAgainLinked('Top', 'Spare'));
    const p = remove(doc, [...FRAME, 'X'], 'miter');
    const after = applyRemoveBiscuits(doc, p);
    expect(miterBiscuitIds(part(after, 'T'))).toEqual([]);
    expect(miterBiscuitIds(part(after, 'X'))).toEqual([]);
  });

  it('a PARTNER on an unselected part sharing with a further unselected part refuses', () => {
    const parts = biscuitFrame('10');
    const spare: Board = { ...parts[2]!, id: 'X', name: 'Spare', position: [40, 40, 0] };
    const raw = docOf([...parts, spare]);
    const doc = migrateDocument(linksToShapes(raw, new Map([[raw.boards[2]!, 'K'], [raw.boards[4]!, 'K']])));
    expect(refused(doc, ['L'], 'miter')).toBe(biscuitAgainLinked('Top', 'Spare'));
  });

  it('a mirrored instance: its slots are removed and the STORED slots are gone', () => {
    const d: Definition = { id: 'd', boards: biscuitedCarcase().boards, instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) => ({ id, name: `Case ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true as const } : {}) });
    const doc = docOf([], { definitions: [d], instances: [inst('i1', 100, true)] });
    expect(worldParts(doc).every((b) => faceIds(b).length > 0)).toBe(true);
    const p = remove(doc, ALL(doc), 'face');
    const after = applyRemoveBiscuits(doc, p);
    for (const b of after.definitions[0]!.boards as Board[]) expect(b.biscuitSlots).toBeUndefined();
    expect(worldParts(after).every((b) => faceIds(b).length === 0)).toBe(true);
    expect(after.hardwareTypes).toEqual(doc.hardwareTypes);
  });

  it('a definition placed twice: one copy selected refuses (linked); both copies selected remove every copy\'s slots', () => {
    const d: Definition = { id: 'd', boards: biscuitedCarcase().boards, instances: [], hardware: [] };
    const inst = (id: string, x: number) => ({ id, name: `Case ${id}`, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const });
    const doc = docOf([], { definitions: [d], instances: [inst('i1', 0), inst('i2', 100)] });
    const parts = worldParts(doc);
    expect(parts).toHaveLength(8);
    const copyOf = (i: number) => parts.filter((b) => flatDocument(doc).boards.find((x) => x.id === b.id)!.name.includes(`i${i}`)).map((b) => b.id);
    const one = copyOf(1);
    expect(one).toHaveLength(4);
    const r = refused(doc, one, 'face');
    expect(typeof r).toBe('string');
    expect(r).toMatch(/is linked to .*, which isn't selected/);
    const p = remove(doc, ALL(doc), 'face');
    expect(p.slots).toBe(32);
    const after = applyRemoveBiscuits(doc, p);
    expect(worldParts(after).every((b) => faceIds(b).length === 0)).toBe(true);
    for (const b of after.definitions[0]!.boards as Board[]) expect(b.biscuitSlots).toBeUndefined();
  });
});
