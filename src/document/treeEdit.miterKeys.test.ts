import { describe, expect, it } from 'vitest';
import { mapWorld, writeBackFlat, writeBackParts } from './treeEdit';
import { flatDocument, worldParts } from './tree';
import { createBoard, createDocument } from './document';
import { sharedOf } from './links';
import { groupItems, makeUniqueItem, ungroupItem } from './treeOps';
import { withMiterKeys } from './miterKeys';
import { chiralAngled } from './turnFixtures';
import type { Board, MiterKey, Posture, Shape, ShapedBoard, SloydDocument } from './types';

/**
 * Keyed miters Task 2 (spec §9's site list): every tree site the `miterKeys` key reaches. A mirrored instance's kerfs are
 * stored LOWERED (its world hand undone), a Shape user's kerfs are SHARED, a split, grouped or ungrouped copy never shares an
 * array, and a key-free part gains no key.
 */
// A CASE kerf (`chiralAngled`'s `a2` slopes along thickness, so the corner's edge runs along width) and a FRAME kerf.
const W: MiterKey = { id: 'w', end: 'min', line: 'width', from: 'min', at: 0.5, kerf: 0.125, depth: 0.375 };
const F: MiterKey = { id: 'f', end: 'min', line: 'thickness', from: 'min', at: 0.25, kerf: 0.125, depth: 0.375 };

/** One plain part in a definition placed once, through a MIRRORED instance (mirrored-instances spec §2). */
const mirroredInstance = (posture: Posture, keys: MiterKey[] = []): SloydDocument => ({
  ...createDocument('M'),
  instances: [{ id: 'i1', name: 'A', definition: 'd1', position: [10, 0, 0], rotation: 0, mirrored: true }],
  definitions: [{ id: 'd1', boards: [withMiterKeys({ ...chiralAngled(posture), id: 'p' }, keys)], instances: [], hardware: [] }],
});
const defPart = (doc: SloydDocument) => doc.definitions[0]!.boards[0] as Board;

describe('a kerf written through a MIRRORED instance is stored with LOWERED flags (spec §9, valueOf: the dangerous site)', () => {
  // Hand-worked: a flat part's mirror runs along `length` (mirrorDim: length on X at turn 0), so the world's `end: min` is
  // the stored `end: max`, `from` untouched on either line. An upright part's runs along `width`: the case kerf (line
  // width) stores `from: max`, the frame kerf (line thickness) is stored exactly as written. Nothing else changes.
  it.each([
    ['flat', W, { ...W, end: 'max' }],
    ['flat', F, { ...F, end: 'max' }],
    ['upright', W, { ...W, from: 'max' }],
    ['upright', F, { ...F }],
  ] as [Posture, MiterKey, MiterKey][])('%s %j: writeBackParts stores the hand-worked lowered kerf, and the world reads it back', (posture, world, stored) => {
    const doc = mirroredInstance(posture);
    const w = worldParts(doc)[0]!;
    const out = writeBackParts(doc, [{ before: w, after: { ...w, miterKeys: [world] } }]);
    expect(defPart(out).miterKeys).toEqual([stored]);
    expect(worldParts(out)[0]!.miterKeys).toEqual([world]);
  });

  it.each(['flat', 'upright'] as Posture[])('%s: the Properties path (mapWorld) stores the same lowered kerf', (posture) => {
    const doc = mirroredInstance(posture);
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, miterKeys: [W] })));
    expect(defPart(out).miterKeys).toEqual([posture === 'flat' ? { ...W, end: 'max' } : { ...W, from: 'max' }]);
  });

  it('an unrelated edit (a move) keeps the stored kerfs the SAME array; a removal stores no key', () => {
    const doc = mirroredInstance('flat', [W]);
    const before = defPart(doc).miterKeys;
    const moved = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, position: [b.position[0] + 1, b.position[1], b.position[2]] as [number, number, number] })));
    expect(defPart(moved).miterKeys).toBe(before);
    const { miterKeys: _m, ...noKeys } = worldParts(doc)[0]!;
    const gone = mapWorld(doc, () => [noKeys as Board]);
    expect('miterKeys' in defPart(gone)).toBe(false);
  });

  // changedKeys: a d0-moving posture change (flat mirrors along length, upright along width) leaves the WORLD list the same
  // array, yet its stored hand must change; only the `cur !== after && cur !== ref` clause writes it.
  it('a posture change through the mirror (d0 moves) keeps the world kerfs as seen, re-lowered along the new d0', () => {
    const doc = mirroredInstance('flat', [{ ...W, end: 'max' }]);
    const seen = worldParts(doc)[0]!.miterKeys;
    expect(seen).toEqual([W]);
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, posture: 'upright' as const })));
    expect(defPart(out).miterKeys).toEqual([{ ...W, from: 'max' }]);
    expect(worldParts(out)[0]!.miterKeys).toEqual(seen);
  });

  it('a key-free part edited through the mirror gains no key (G5)', () => {
    const doc = mirroredInstance('flat');
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, length: 21 })));
    expect('miterKeys' in defPart(out)).toBe(false);
  });
});

describe('miterKeys on a Shape (SHARED, inv 45)', () => {
  const plain = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Side', length: 20, width: 6, thickness: 0.75, ...over });
  const linked = (keys: MiterKey[], mirrored = false): SloydDocument => ({
    ...createDocument('L'),
    shapes: [{ id: 's1', ...sharedOf(withMiterKeys(plain(), keys)) }],
    boards: [
      { id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
      { id: 'b', name: 'B', position: [40, 0, 0], rotation: 0, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) } satisfies ShapedBoard,
    ],
  });
  const shape = (doc: SloydDocument): Shape => doc.shapes[0]!;
  const at = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;

  it('a Shape\'s miterKeys change moves every user; nothing is stored on the users', () => {
    const doc = linked([W]);
    const edited = [{ ...W, depth: 0.5 }];
    const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'a' ? { ...b, miterKeys: edited } : b)));
    expect(shape(out).miterKeys).toEqual(edited);
    expect(at(out, 'a').miterKeys).toEqual(edited);
    expect(at(out, 'b').miterKeys).toEqual(edited);
    expect(out.boards.map((b) => 'miterKeys' in b)).toEqual([false, false]);
  });

  it('a kerf written on the MIRRORED user is stored in the Shape\'s hand; the unmirrored user reads it lowered', () => {
    const doc = linked([], true);
    const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, miterKeys: [W] } : b)));
    expect(shape(out).miterKeys).toEqual([{ ...W, end: 'max' }]);
    expect(at(out, 'b').miterKeys).toEqual([W]);
    expect(at(out, 'a').miterKeys).toEqual([{ ...W, end: 'max' }]);
  });

  it('an unrelated edit on the MIRRORED user keeps the Shape\'s kerfs the SAME array (withShapeFeatures, lowerOwnMirror)', () => {
    const doc = linked([W], true);
    const before = shape(doc).miterKeys;
    const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, name: 'Right' } : b)));
    expect(shape(out).miterKeys).toBe(before);
    const grown = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, width: 7 } : b)));
    expect(shape(grown).miterKeys).toBe(before);
  });

  it.each<[MiterKey[] | undefined]>([[[]], [undefined]])('a removal (%j) on a user stores no key on the Shape (storedValue: ABSENT)', (v) => {
    for (const id of ['a', 'b']) {
      const doc = linked([W], true);
      const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === id ? { ...b, miterKeys: v } : b)));
      expect('miterKeys' in shape(out), id).toBe(false);
      expect(worldParts(out).every((b) => !('miterKeys' in b)), id).toBe(true);
    }
  });
});

describe('groupSignature: kerfs by value, id-free, in order (regroupShapes, resultSignature)', () => {
  const leg = { id: 's1', length: 28, width: 1.75, thickness: 1.75, material: 'oak', grain: 'length' as const, posture: 'flat' as const, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long' as const, hardware: [] };
  const four = (): SloydDocument => ({ ...createDocument(), shapes: [leg],
    boards: [0, 1, 2, 3].map((k) => ({ id: `l${k}`, name: `Leg ${k}`, position: [k * 10, 0, 0] as [number, number, number], rotation: 0 as const, shape: 's1' })) });
  const flat = (doc: SloydDocument) => flatDocument(doc).boards;

  it('four shaped users given kerfs that differ only by id stay one Shape (the first\'s ids)', () => {
    const doc = four();
    const before = flat(doc);
    const out = writeBackFlat(doc, before, before.map((b, k) => ({ ...b, miterKeys: [{ ...W, id: `m${k}` }] })));
    expect(out.shapes).toHaveLength(1);
    expect(out.shapes[0]!.miterKeys!.map((s) => s.id)).toEqual(['m0']);
  });

  it.each<[string, Partial<MiterKey>]>([['depth', { depth: 0.5 }], ['line', { line: 'thickness' }], ['material', { material: 'walnut' }]])(
    'a user whose kerf differs by %s gets its own Shape', (_n, diff) => {
      const doc = four();
      const before = flat(doc);
      const out = writeBackFlat(doc, before, before.map((b, k) => ({ ...b, miterKeys: [{ ...W, id: `m${k}`, ...(k === 1 ? diff : {}) }] })));
      expect(out.shapes).toHaveLength(2);
    });
});

describe('copies never share a kerf array (Group, Ungroup, Make Unique, a split definition)', () => {
  const twice = (): SloydDocument => ({
    ...createDocument('T'),
    instances: [0, 1].map((k) => ({ id: `i${k}`, name: `D${k}`, definition: 'd1', position: [k * 30, 0, 0] as [number, number, number], rotation: 0 as const })),
    definitions: [{ id: 'd1', boards: [withMiterKeys({ ...chiralAngled('flat'), id: 'p' }, [{ ...W, end: 'max' }])], instances: [], hardware: [] }],
  });
  const d1Part = (doc: SloydDocument) => doc.definitions.find((d) => d.id === 'd1')!.boards[0] as Board;

  it('Ungroup: the lifted part owns its kerfs (equal values, never the definition\'s array or objects)', () => {
    const doc = twice();
    const r = ungroupItem(doc, 'i0')!;
    const lifted = r.doc.boards[0] as Board;
    expect(lifted.miterKeys).toEqual(d1Part(doc).miterKeys);
    expect(lifted.miterKeys).not.toBe(d1Part(r.doc).miterKeys);
    expect(lifted.miterKeys![0]).not.toBe(d1Part(r.doc).miterKeys![0]);
  });

  // Group MOVES the stored record into the new definition (inv 46: "Group moves nothing"; no copy site, the previous document
  // is an immutable undo snapshot), so its kerfs are kept exactly; Ungroup of that group then lifts an owned copy.
  it('Group keeps the kerfs exactly and adds none; Ungrouping it back lifts an owned copy', () => {
    const src = withMiterKeys({ ...chiralAngled('flat'), id: 'p' }, [W]);
    const doc: SloydDocument = { ...createDocument('G'), boards: [src, { ...chiralAngled('flat'), id: 'q', name: 'Other', position: [30, 0, 0] }] };
    const g = groupItems(doc, null, ['p', 'q'])!;
    const inDef = g.doc.definitions.flatMap((d) => d.boards);
    expect((inDef.find((b) => b.id === 'p') as Board).miterKeys).toEqual([W]);
    expect(inDef.filter((b) => 'miterKeys' in b).map((b) => b.id)).toEqual(['p']);
    const u = ungroupItem(g.doc, g.path)!;
    const lifted = u.doc.boards.find((b) => (b as Board).miterKeys) as Board;
    expect(lifted.miterKeys).toEqual([W]);
    expect(lifted.miterKeys).not.toBe(src.miterKeys);
    expect(lifted.miterKeys![0]).not.toBe(src.miterKeys![0]);
    expect(u.doc.boards.filter((b) => 'miterKeys' in b)).toHaveLength(1);
  });

  it('Make Unique: the copy\'s part owns its kerfs', () => {
    const doc = twice();
    const out = makeUniqueItem(doc, 'i1')!;
    const copy = out.definitions.find((d) => d.id === out.instances[1]!.definition)!.boards[0] as Board;
    expect(copy.miterKeys).toEqual(d1Part(out).miterKeys);
    expect(copy.miterKeys).not.toBe(d1Part(out).miterKeys);
    expect(copy.miterKeys![0]).not.toBe(d1Part(out).miterKeys![0]);
  });

  it('a split definition (writeBackFlat) owns its kerfs', () => {
    const doc = twice();
    const before = flatDocument(doc).boards;
    const out = writeBackFlat(doc, before, before.map((b, k) => (k === 1 ? { ...b, material: 'oak' } : b)));
    expect(out.instances[1]!.definition).not.toBe('d1');
    const split = out.definitions.find((d) => d.id === out.instances[1]!.definition)!.boards[0] as Board;
    expect(split.miterKeys).toEqual(d1Part(out).miterKeys);
    expect(split.miterKeys).not.toBe(d1Part(out).miterKeys);
    expect(split.miterKeys![0]).not.toBe(d1Part(out).miterKeys![0]);
  });

  it('a key-free part copied by each gains no key (G5)', () => {
    const doc = twice();
    const { miterKeys: _m, ...bare } = d1Part(doc);
    doc.definitions[0]!.boards[0] = bare as Board;
    expect('miterKeys' in (ungroupItem(doc, 'i0')!.doc.boards[0] as Board)).toBe(false);
    const u = makeUniqueItem(doc, 'i1')!;
    expect(u.definitions.every((d) => d.boards.every((b) => !('miterKeys' in b)))).toBe(true);
  });
});
