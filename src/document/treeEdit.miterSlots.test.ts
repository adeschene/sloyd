import { describe, expect, it } from 'vitest';
import { mapWorld, writeBackFlat, writeBackParts } from './treeEdit';
import { flatDocument, worldParts } from './tree';
import { createBoard, createDocument } from './document';
import { sharedOf } from './links';
import { makeUniqueItem, ungroupItem } from './treeOps';
import { withMiterSlots } from './miterSlots';
import { chiralAngled } from './turnFixtures';
import type { Board, MiterSlot, Posture, Shape, ShapedBoard, SloydDocument } from './types';

/**
 * Splined miters Task 2 (spec §9.1): every tree site the `miterSlots` key reaches. A mirrored instance's slots are stored
 * LOWERED (its world hand undone), a Shape user's slots are SHARED, a split or ungrouped copy never shares an array, and a
 * slot-free part gains no key.
 */
const W: MiterSlot = { id: 'w', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.375, short: 0.125, depth: 0.25 };

/** One plain part in a definition placed once, through a MIRRORED instance (mirrored-instances spec §2). */
const mirroredInstance = (posture: Posture, slots: MiterSlot[] = []): SloydDocument => ({
  ...createDocument('M'),
  instances: [{ id: 'i1', name: 'A', definition: 'd1', position: [10, 0, 0], rotation: 0, mirrored: true }],
  definitions: [{ id: 'd1', boards: [withMiterSlots({ ...chiralAngled(posture), id: 'p' }, slots)], instances: [], hardware: [] }],
});
const defPart = (doc: SloydDocument) => doc.definitions[0]!.boards[0] as Board;

describe('a slot written through a MIRRORED instance is stored with LOWERED flags (spec §9.1, valueOf)', () => {
  // Hand-worked: a flat part's mirror runs along `length` (mirrorDim: length on X at turn 0), so the world's `end: min` is
  // the stored `end: max`; an upright part's runs along `width`, so `stationFrom` flips. Nothing else changes.
  it.each([
    ['flat', { ...W, end: 'max' }],
    ['upright', { ...W, stationFrom: 'max' }],
  ] as [Posture, MiterSlot][])('%s: writeBackParts stores the hand-worked lowered slot, and the world reads W back', (posture, stored) => {
    const doc = mirroredInstance(posture);
    const w = worldParts(doc)[0]!;
    const out = writeBackParts(doc, [{ before: w, after: { ...w, miterSlots: [W] } }]);
    expect(defPart(out).miterSlots).toEqual([stored]);
    expect(worldParts(out)[0]!.miterSlots).toEqual([W]);
  });

  it.each(['flat', 'upright'] as Posture[])('%s: the Properties path (mapWorld) stores the same lowered slot', (posture) => {
    const doc = mirroredInstance(posture);
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, miterSlots: [W] })));
    expect(defPart(out).miterSlots).toEqual([posture === 'flat' ? { ...W, end: 'max' } : { ...W, stationFrom: 'max' }]);
  });

  it('an unrelated edit (a move) keeps the stored slots the SAME array; a removal stores no key', () => {
    const doc = mirroredInstance('flat', [W]);
    const before = defPart(doc).miterSlots;
    const moved = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, position: [b.position[0] + 1, b.position[1], b.position[2]] as [number, number, number] })));
    expect(defPart(moved).miterSlots).toBe(before);
    const { miterSlots: _m, ...noSlots } = worldParts(doc)[0]!;
    const gone = mapWorld(doc, () => [noSlots as Board]);
    expect('miterSlots' in defPart(gone)).toBe(false);
  });

  // changedKeys: a d0-moving posture change (flat mirrors along length, upright along width) leaves the WORLD list the same
  // array, yet its stored hand must change; only the `cur !== after && cur !== ref` clause writes it.
  it('a posture change through the mirror (d0 moves) keeps the world slots as seen, re-lowered along the new d0', () => {
    const doc = mirroredInstance('flat', [{ ...W, end: 'max' }]);
    const seen = worldParts(doc)[0]!.miterSlots;
    expect(seen).toEqual([W]);
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, posture: 'upright' as const })));
    expect(defPart(out).miterSlots).toEqual([{ ...W, stationFrom: 'max' }]);
    expect(worldParts(out)[0]!.miterSlots).toEqual(seen);
  });

  it('a slot-free part edited through the mirror gains no key (G5)', () => {
    const doc = mirroredInstance('flat');
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, length: 21 })));
    expect('miterSlots' in defPart(out)).toBe(false);
  });
});

describe('miterSlots on a Shape (SHARED, inv 45)', () => {
  const plain = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Side', length: 20, width: 6, thickness: 0.75, ...over });
  const linked = (slots: MiterSlot[], mirrored = false): SloydDocument => ({
    ...createDocument('L'),
    shapes: [{ id: 's1', ...sharedOf(withMiterSlots(plain(), slots)) }],
    boards: [
      { id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
      { id: 'b', name: 'B', position: [40, 0, 0], rotation: 0, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) } satisfies ShapedBoard,
    ],
  });
  const shape = (doc: SloydDocument): Shape => doc.shapes[0]!;
  const at = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;

  it('a Shape\'s miterSlots change moves every user; nothing is stored on the users', () => {
    const doc = linked([W]);
    const edited = [{ ...W, depth: 0.375 }];
    const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'a' ? { ...b, miterSlots: edited } : b)));
    expect(shape(out).miterSlots).toEqual(edited);
    expect(at(out, 'a').miterSlots).toEqual(edited);
    expect(at(out, 'b').miterSlots).toEqual(edited);
    expect(out.boards.map((b) => 'miterSlots' in b)).toEqual([false, false]);
  });

  it('a slot written on the MIRRORED user is stored in the Shape\'s hand; the unmirrored user reads it lowered', () => {
    const doc = linked([], true);
    const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, miterSlots: [W] } : b)));
    expect(shape(out).miterSlots).toEqual([{ ...W, end: 'max' }]);
    expect(at(out, 'b').miterSlots).toEqual([W]);
    expect(at(out, 'a').miterSlots).toEqual([{ ...W, end: 'max' }]);
  });

  it('an unrelated edit on the MIRRORED user keeps the Shape\'s slots the SAME array (withShapeFeatures, lowerOwnMirror)', () => {
    const doc = linked([W], true);
    const before = shape(doc).miterSlots;
    const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, name: 'Right' } : b)));
    expect(shape(out).miterSlots).toBe(before);
    const grown = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, width: 7 } : b)));
    expect(shape(grown).miterSlots).toBe(before);
  });

  it.each<[MiterSlot[] | undefined]>([[[]], [undefined]])('a removal (%j) on a user stores no key on the Shape (storedValue: ABSENT)', (v) => {
    for (const id of ['a', 'b']) {
      const doc = linked([W], true);
      const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === id ? { ...b, miterSlots: v } : b)));
      expect('miterSlots' in shape(out), id).toBe(false);
      expect(worldParts(out).every((b) => !('miterSlots' in b)), id).toBe(true);
    }
  });
});

describe('groupSignature: slots by value, id-free, in order (regroupShapes, resultSignature)', () => {
  const leg = { id: 's1', length: 28, width: 1.75, thickness: 1.75, material: 'oak', grain: 'length' as const, posture: 'flat' as const, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long' as const, hardware: [] };
  const four = (): SloydDocument => ({ ...createDocument(), shapes: [leg],
    boards: [0, 1, 2, 3].map((k) => ({ id: `l${k}`, name: `Leg ${k}`, position: [k * 10, 0, 0] as [number, number, number], rotation: 0 as const, shape: 's1' })) });
  const flat = (doc: SloydDocument) => flatDocument(doc).boards;

  it('four shaped users given slots that differ only by id stay one Shape (the first\'s ids)', () => {
    const doc = four();
    const before = flat(doc);
    const out = writeBackFlat(doc, before, before.map((b, k) => ({ ...b, miterSlots: [{ ...W, id: `m${k}` }] })));
    expect(out.shapes).toHaveLength(1);
    expect(out.shapes[0]!.miterSlots!.map((s) => s.id)).toEqual(['m0']);
  });

  it('a user whose slot differs by a value gets its own Shape', () => {
    const doc = four();
    const before = flat(doc);
    const out = writeBackFlat(doc, before, before.map((b, k) => ({ ...b, miterSlots: [{ ...W, id: `m${k}`, depth: k === 1 ? 0.375 : 0.25 }] })));
    expect(out.shapes).toHaveLength(2);
    expect(worldParts(out).map((b) => b.miterSlots![0]!.depth)).toEqual([0.25, 0.375, 0.25, 0.25]);
  });
});

describe('copies never share a slot array (Ungroup, Make Unique, a split definition)', () => {
  const twice = (): SloydDocument => ({
    ...createDocument('T'),
    instances: [0, 1].map((k) => ({ id: `i${k}`, name: `D${k}`, definition: 'd1', position: [k * 30, 0, 0] as [number, number, number], rotation: 0 as const })),
    definitions: [{ id: 'd1', boards: [withMiterSlots({ ...chiralAngled('flat'), id: 'p' }, [{ ...W, end: 'max' }])], instances: [], hardware: [] }],
  });
  const d1Part = (doc: SloydDocument) => doc.definitions.find((d) => d.id === 'd1')!.boards[0] as Board;

  it('Ungroup: the lifted part owns its slots (equal values, never the definition\'s array or objects)', () => {
    const doc = twice();
    const r = ungroupItem(doc, 'i0')!;
    const lifted = r.doc.boards[0] as Board;
    expect(lifted.miterSlots).toEqual(d1Part(doc).miterSlots);
    expect(lifted.miterSlots).not.toBe(d1Part(r.doc).miterSlots);
    expect(lifted.miterSlots![0]).not.toBe(d1Part(r.doc).miterSlots![0]);
  });

  it('Make Unique: the copy\'s part owns its slots', () => {
    const doc = twice();
    const out = makeUniqueItem(doc, 'i1')!;
    const copy = out.definitions.find((d) => d.id === out.instances[1]!.definition)!.boards[0] as Board;
    expect(copy.miterSlots).toEqual(d1Part(out).miterSlots);
    expect(copy.miterSlots).not.toBe(d1Part(out).miterSlots);
    expect(copy.miterSlots![0]).not.toBe(d1Part(out).miterSlots![0]);
  });

  it('a split definition (writeBackFlat) owns its slots', () => {
    const doc = twice();
    const before = flatDocument(doc).boards;
    const out = writeBackFlat(doc, before, before.map((b, k) => (k === 1 ? { ...b, material: 'oak' } : b)));
    expect(out.instances[1]!.definition).not.toBe('d1');
    const split = out.definitions.find((d) => d.id === out.instances[1]!.definition)!.boards[0] as Board;
    expect(split.miterSlots).toEqual(d1Part(out).miterSlots);
    expect(split.miterSlots).not.toBe(d1Part(out).miterSlots);
    expect(split.miterSlots![0]).not.toBe(d1Part(out).miterSlots![0]);
  });

  it('a slot-free part copied by each gains no key (G5)', () => {
    const doc = twice();
    const { miterSlots: _m, ...bare } = d1Part(doc);
    doc.definitions[0]!.boards[0] = bare as Board;
    expect('miterSlots' in (ungroupItem(doc, 'i0')!.doc.boards[0] as Board)).toBe(false);
    const u = makeUniqueItem(doc, 'i1')!;
    expect(u.definitions.every((d) => d.boards.every((b) => !('miterSlots' in b)))).toBe(true);
  });
});

/*
 * Through splines Task 2: a THROUGH slot (no stopped run, `through: true`) and a slot `material` through the same sites.
 */
const T: MiterSlot = { id: 't', end: 'min', through: true, insetFrom: 'min', inset: 0.375, short: 0.125, depth: 0.25, material: 'ash1' };

describe('a through slot through the tree sites', () => {
  it.each([
    ['flat', { ...T, end: 'max' }],
    ['upright', { ...T }],
  ] as [Posture, MiterSlot][])('%s: a mirrored instance stores the lowered form, gaining no stationFrom key', (posture, stored) => {
    const doc = mirroredInstance(posture);
    const w = worldParts(doc)[0]!;
    const out = writeBackParts(doc, [{ before: w, after: { ...w, miterSlots: [T] } }]);
    expect(defPart(out).miterSlots).toEqual([stored]);
    for (const s of defPart(out).miterSlots!) {
      expect('stationFrom' in s || 'station' in s || 'long' in s).toBe(false);
      expect(s.through).toBe(true);
      expect(s.material).toBe('ash1');
    }
    expect(worldParts(out)[0]!.miterSlots).toEqual([T]);
  });

  it('a Shape user: the through slot and material are shared, copied through resolveBoard', () => {
    const plain = createBoard({ id: 'a', name: 'Side', length: 20, width: 6, thickness: 0.75 });
    const doc: SloydDocument = {
      ...createDocument('L'),
      shapes: [{ id: 's1', ...sharedOf(withMiterSlots(plain, [T])) }],
      boards: [{ id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard],
    };
    const got = worldParts(doc)[0]!.miterSlots![0]!;
    expect(got).toEqual(T);
    expect(got).not.toBe(doc.shapes[0]!.miterSlots![0]);
  });

  const leg = { id: 's1', length: 28, width: 1.75, thickness: 1.75, material: 'oak', grain: 'length' as const, posture: 'flat' as const, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long' as const, hardware: [] };
  const four = (): SloydDocument => ({ ...createDocument(), shapes: [leg],
    boards: [0, 1, 2, 3].map((k) => ({ id: `l${k}`, name: `Leg ${k}`, position: [k * 10, 0, 0] as [number, number, number], rotation: 0 as const, shape: 's1' })) });
  const stopped: MiterSlot = { ...W, depth: 0.25 };
  // A stopped slot whose numbers equal the through slot's shared ones: only `through` and the stopped run tell them apart.
  const variants: [string, (k: number) => MiterSlot][] = [
    ['through vs stopped', (k) => (k === 1 ? { ...stopped, id: 'x', inset: T.inset, short: T.short } : { id: 'x', end: 'min', through: true, insetFrom: 'min', inset: T.inset, short: T.short, depth: 0.25 })],
    ['material vs none', (k) => { const { material: _m, ...rest } = T; return { ...(k === 1 ? rest : T), id: 'x' } as MiterSlot; }],
  ];
  it.each(variants)('groupSignature: %s makes its own Shape', (_n, make) => {
    const doc = four();
    const before = flatDocument(doc).boards;
    const out = writeBackFlat(doc, before, before.map((b, k) => ({ ...b, miterSlots: [make(k)] })));
    expect(out.shapes).toHaveLength(2);
  });
  it('groupSignature: equal through slots with equal material stay one Shape', () => {
    const doc = four();
    const before = flatDocument(doc).boards;
    const out = writeBackFlat(doc, before, before.map((b, k) => ({ ...b, miterSlots: [{ ...T, id: `m${k}` }] })));
    expect(out.shapes).toHaveLength(1);
  });

  it('Ungroup and Make Unique never share the through slot object or array', () => {
    const doc: SloydDocument = {
      ...createDocument('T'),
      instances: [0, 1].map((k) => ({ id: `i${k}`, name: `D${k}`, definition: 'd1', position: [k * 30, 0, 0] as [number, number, number], rotation: 0 as const })),
      definitions: [{ id: 'd1', boards: [withMiterSlots({ ...chiralAngled('flat'), id: 'p' }, [T])], instances: [], hardware: [] }],
    };
    const lifted = ungroupItem(doc, 'i0')!.doc.boards[0] as Board;
    const orig = doc.definitions[0]!.boards[0] as Board;
    expect(lifted.miterSlots).toEqual(orig.miterSlots);
    expect(lifted.miterSlots).not.toBe(orig.miterSlots);
    expect(lifted.miterSlots![0]).not.toBe(orig.miterSlots![0]);
    const u = makeUniqueItem(doc, 'i1')!;
    const copy = u.definitions.find((d) => d.id === u.instances[1]!.definition)!.boards[0] as Board;
    const o2 = u.definitions.find((d) => d.id === 'd1')!.boards[0] as Board;
    expect(copy.miterSlots).toEqual(o2.miterSlots);
    expect(copy.miterSlots![0]).not.toBe(o2.miterSlots![0]);
  });
});
