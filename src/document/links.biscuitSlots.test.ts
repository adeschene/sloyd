import { beforeEach, describe, expect, it } from 'vitest';
import { mapWorld, writeBackFlat, writeBackParts } from './treeEdit';
import { flatDocument, worldParts } from './tree';
import { createBoard, createDocument } from './document';
import { LINK_FIELDS, sameShared, sharedOf, sharedPatch } from './links';
import { mirrorDim } from './frames';
import { groupItems, makeUniqueItem, ungroupItem } from './treeOps';
import { mirrorBiscuitSlots, withBiscuitSlots } from './biscuitSlots';
import { chiralPart } from './turnFixtures';
import { useStore } from '../store/store';
import type { BiscuitSlot, Board, Posture, Shape, ShapedBoard, SloydDocument } from './types';

/**
 * Butt biscuits Task 1 (spec §3.1 "Links", "Mirrors", "Every copy and compare site"): `biscuitSlots` is SHARED (inv 45), stored
 * LOWERED through a mirror (inv 44, 46), never shared as an array by a copy, never in a shape-mate's patch, and a slot-free part
 * gains no key (G5). Each site gets an explicit test: a missed copy fails silently.
 */
// An END slot (face length) along width, and a BROAD-face slot (face thickness) along length (across width).
const E: BiscuitSlot = { id: 'e', face: 'length', from: 'min', along: 'width', alongFrom: 'min', station: 1, long: 2.125, acrossFrom: 'min', inset: 0.671875, short: 0.15625, depth: 0.5, biscuit: '20' };
const B: BiscuitSlot = { id: 't', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 4, long: 1.75, acrossFrom: 'min', inset: 1, short: 0.15625, depth: 0.3125, biscuit: '0' };
const flipped = (s: BiscuitSlot, k: 'from' | 'alongFrom' | 'acrossFrom'): BiscuitSlot => ({ ...s, [k]: s[k] === 'min' ? 'max' : 'min' });

describe('LINK_FIELDS and links.ts (inv 45)', () => {
  const plain = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Side', length: 20, width: 6, thickness: 0.75, ...over });

  it('biscuitSlots is SHARED', () => expect(LINK_FIELDS.biscuitSlots).toBe('shared'));

  it('sharedOf copies the list (equal values, never the same array or objects); a slot-free part gives no key', () => {
    const b = withBiscuitSlots(plain(), [E, B]);
    const s = sharedOf(b);
    expect(s.biscuitSlots).toEqual(b.biscuitSlots);
    expect(s.biscuitSlots).not.toBe(b.biscuitSlots);
    expect(s.biscuitSlots![0]).not.toBe(b.biscuitSlots![0]);
    expect('biscuitSlots' in sharedOf(plain())).toBe(false);
  });

  it('sharedPatch copies a list, and an emptied or undefined list is a removal (undefined), never []', () => {
    const p = sharedPatch({ biscuitSlots: [E] });
    expect(p.biscuitSlots).toEqual([E]);
    expect(p.biscuitSlots![0]).not.toBe(E);
    for (const v of [[], undefined]) {
      const r = sharedPatch({ biscuitSlots: v });
      expect('biscuitSlots' in r).toBe(true);
      expect(r.biscuitSlots).toBeUndefined();
    }
    expect('biscuitSlots' in sharedPatch({ length: 3 })).toBe(false);
  });

  it('sameShared compares the list in order, ids included; absent equals absent', () => {
    const a = withBiscuitSlots(plain(), [E]);
    expect(sameShared(a, withBiscuitSlots(plain(), [{ ...E }]))).toBe(true);
    expect(sameShared(a, withBiscuitSlots(plain(), [{ ...E, depth: 0.4375 }]))).toBe(false);
    expect(sameShared(a, withBiscuitSlots(plain(), [{ ...E, id: 'x' }]))).toBe(false);
    expect(sameShared(a, plain())).toBe(false);
    expect(sameShared(plain(), plain())).toBe(true);
  });
});

/** One plain part in a definition placed once, through a MIRRORED instance (mirrored-instances spec §2). */
const mirroredInstance = (posture: Posture, slots: BiscuitSlot[] = []): SloydDocument => ({
  ...createDocument('M'),
  instances: [{ id: 'i1', name: 'A', definition: 'd1', position: [10, 0, 0], rotation: 0, mirrored: true }],
  definitions: [{ id: 'd1', boards: [withBiscuitSlots({ ...chiralPart(posture), id: 'p' }, slots)], instances: [], hardware: [] }],
});
const defPart = (doc: SloydDocument) => doc.definitions[0]!.boards[0] as Board;

describe('a face slot written through a MIRRORED instance is stored with LOWERED flags (Review Focus 1)', () => {
  // Hand-worked: a flat part's mirror runs along `length` (mirrorDim at turn 0), so the end slot's `from` flips and the broad
  // slot (along length) flips `alongFrom`. An upright part's runs along `width`: the end slot (along width) flips `alongFrom`,
  // the broad slot (across width) flips `acrossFrom`. Nothing else changes.
  it.each([
    ['flat', E, flipped(E, 'from')],
    ['flat', B, flipped(B, 'alongFrom')],
    ['upright', E, flipped(E, 'alongFrom')],
    ['upright', B, flipped(B, 'acrossFrom')],
  ] as [Posture, BiscuitSlot, BiscuitSlot][])('%s %j: writeBackParts stores the hand-worked lowered slot, and the world reads it back', (posture, world, stored) => {
    const doc = mirroredInstance(posture);
    const w = worldParts(doc)[0]!;
    const out = writeBackParts(doc, [{ before: w, after: { ...w, biscuitSlots: [world] } }]);
    expect(defPart(out).biscuitSlots).toEqual([stored]);
    expect(worldParts(out)[0]!.biscuitSlots).toEqual([world]);
  });

  it.each(['flat', 'upright'] as Posture[])('%s: the Properties path (mapWorld) stores the same lowered slot', (posture) => {
    const doc = mirroredInstance(posture);
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, biscuitSlots: [E] })));
    expect(defPart(out).biscuitSlots).toEqual([posture === 'flat' ? flipped(E, 'from') : flipped(E, 'alongFrom')]);
  });

  it('an unrelated edit (a move) keeps the stored slots the SAME array; a removal stores no key', () => {
    const doc = mirroredInstance('flat', [E, B]);
    const before = defPart(doc).biscuitSlots;
    const moved = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, position: [b.position[0] + 1, b.position[1], b.position[2]] as [number, number, number] })));
    expect(defPart(moved).biscuitSlots).toBe(before);
    const { biscuitSlots: _s, ...bare } = worldParts(doc)[0]!;
    const gone = mapWorld(doc, () => [bare as Board]);
    expect('biscuitSlots' in defPart(gone)).toBe(false);
  });

  it('a posture change through the mirror (d0 moves) keeps the world slots as seen, re-lowered along the new d0', () => {
    const doc = mirroredInstance('flat', [flipped(E, 'from')]);
    const seen = worldParts(doc)[0]!.biscuitSlots;
    expect(seen).toEqual([E]);
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, posture: 'upright' as const })));
    expect(defPart(out).biscuitSlots).toEqual([flipped(E, 'alongFrom')]);
    expect(worldParts(out)[0]!.biscuitSlots).toEqual(seen);
  });

  it('a slot-free part edited through the mirror gains no key (G5)', () => {
    const doc = mirroredInstance('flat');
    const out = mapWorld(doc, (ws) => ws.map((b) => ({ ...b, length: 21 })));
    expect('biscuitSlots' in defPart(out)).toBe(false);
  });
});

describe('biscuitSlots on a Shape (SHARED, inv 45)', () => {
  const plain = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Side', length: 20, width: 6, thickness: 0.75, ...over });
  const linked = (slots: BiscuitSlot[], mirrored = false): SloydDocument => ({
    ...createDocument('L'),
    shapes: [{ id: 's1', ...sharedOf(withBiscuitSlots(plain(), slots)) }],
    boards: [
      { id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
      { id: 'b', name: 'B', position: [40, 0, 0], rotation: 0, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) } satisfies ShapedBoard,
    ],
  });
  const shape = (doc: SloydDocument): Shape => doc.shapes[0]!;
  const at = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;

  it('resolveBoard gives each user its own copy; a slot-free Shape gives no key', () => {
    const doc = linked([E]);
    expect(at(doc, 'a').biscuitSlots).toEqual([E]);
    expect(at(doc, 'a').biscuitSlots).not.toBe(shape(doc).biscuitSlots);
    expect(at(doc, 'a').biscuitSlots![0]).not.toBe(at(doc, 'b').biscuitSlots![0]);
    expect(worldParts(linked([])).every((b) => !('biscuitSlots' in b))).toBe(true);
    // A Shape carrying the key stored empty or undefined (never written so, but read safely) is no list on a user.
    for (const v of [[], undefined]) {
      const odd: SloydDocument = { ...linked([]), shapes: [{ ...shape(linked([])), biscuitSlots: v }] };
      expect(worldParts(odd).every((b) => !('biscuitSlots' in b)), JSON.stringify(v)).toBe(true);
    }
  });

  it('a change on one user moves every user; nothing is stored on the users', () => {
    const doc = linked([E]);
    const edited = [{ ...E, depth: 0.4375 }];
    const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'a' ? { ...b, biscuitSlots: edited } : b)));
    expect(shape(out).biscuitSlots).toEqual(edited);
    expect(at(out, 'b').biscuitSlots).toEqual(edited);
    expect(out.boards.map((b) => 'biscuitSlots' in b)).toEqual([false, false]);
  });

  it('a slot written on the MIRRORED user is stored in the Shape\'s hand; the unmirrored user reads it lowered', () => {
    const doc = linked([], true);
    const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, biscuitSlots: [E] } : b)));
    expect(shape(out).biscuitSlots).toEqual([flipped(E, 'from')]);
    expect(at(out, 'b').biscuitSlots).toEqual([E]);
    expect(at(out, 'a').biscuitSlots).toEqual([flipped(E, 'from')]);
  });

  it('an unrelated edit on the MIRRORED user keeps the Shape\'s slots the SAME array (withShapeFeatures, lowerOwnMirror)', () => {
    const doc = linked([E, B], true);
    const before = shape(doc).biscuitSlots;
    expect(shape(mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, name: 'Right' } : b)))).biscuitSlots).toBe(before);
    expect(shape(mapWorld(doc, (ws) => ws.map((b) => (b.id === 'b' ? { ...b, width: 7 } : b)))).biscuitSlots).toBe(before);
  });

  it.each<[BiscuitSlot[] | undefined]>([[[]], [undefined]])('an emptied list (%j) on a user removes the key on the Shape (storedValue: ABSENT)', (v) => {
    for (const id of ['a', 'b']) {
      const doc = linked([E], true);
      const out = mapWorld(doc, (ws) => ws.map((b) => (b.id === id ? { ...b, biscuitSlots: v } : b)));
      expect('biscuitSlots' in shape(out), id).toBe(false);
      expect(worldParts(out).every((b) => !('biscuitSlots' in b)), id).toBe(true);
    }
  });
});

describe('groupSignature: slots by value, id-free, in order (regroupShapes, resultSignature)', () => {
  const leg = { id: 's1', length: 28, width: 1.75, thickness: 1.75, material: 'oak', grain: 'length' as const, posture: 'flat' as const, cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long' as const, hardware: [] };
  const four = (): SloydDocument => ({ ...createDocument(), shapes: [leg],
    boards: [0, 1, 2, 3].map((k) => ({ id: `l${k}`, name: `Leg ${k}`, position: [k * 10, 0, 0] as [number, number, number], rotation: 0 as const, shape: 's1' })) });

  it('four shaped users given slots that differ only by id stay one Shape (the first\'s ids)', () => {
    const doc = four();
    const before = flatDocument(doc).boards;
    const out = writeBackFlat(doc, before, before.map((b, k) => ({ ...b, biscuitSlots: [{ ...B, id: `m${k}` }] })));
    expect(out.shapes).toHaveLength(1);
    expect(out.shapes[0]!.biscuitSlots!.map((s) => s.id)).toEqual(['m0']);
  });

  it.each<[string, Partial<BiscuitSlot>]>([['depth', { depth: 0.375 }], ['face', { face: 'width' }], ['biscuit', { biscuit: '10' }], ['acrossFrom', { acrossFrom: 'max' }]])(
    'a user whose slot differs by %s gets its own Shape', (_n, diff) => {
      const doc = four();
      const before = flatDocument(doc).boards;
      const out = writeBackFlat(doc, before, before.map((b, k) => ({ ...b, biscuitSlots: [{ ...B, id: `m${k}`, ...(k === 1 ? diff : {}) }] })));
      expect(out.shapes).toHaveLength(2);
    });
});

describe('copies never share a slot array (Group, Ungroup, Make Unique, a split definition)', () => {
  const twice = (): SloydDocument => ({
    ...createDocument('T'),
    instances: [0, 1].map((k) => ({ id: `i${k}`, name: `D${k}`, definition: 'd1', position: [k * 30, 0, 0] as [number, number, number], rotation: 0 as const })),
    definitions: [{ id: 'd1', boards: [withBiscuitSlots({ ...chiralPart('flat'), id: 'p' }, [E, B])], instances: [], hardware: [] }],
  });
  const d1Part = (doc: SloydDocument) => doc.definitions.find((d) => d.id === 'd1')!.boards[0] as Board;
  const owned = (copy: Board, src: Board) => {
    expect(copy.biscuitSlots).toEqual(src.biscuitSlots);
    expect(copy.biscuitSlots).not.toBe(src.biscuitSlots);
    expect(copy.biscuitSlots![0]).not.toBe(src.biscuitSlots![0]);
  };

  it('Ungroup: the lifted part owns its slots', () => {
    const doc = twice();
    const r = ungroupItem(doc, 'i0')!;
    owned(r.doc.boards[0] as Board, d1Part(r.doc));
  });

  // Group MOVES the stored record into the new definition (inv 46): its slots are kept exactly; Ungroup then lifts an owned copy.
  it('Group keeps the slots exactly and adds none; Ungrouping it back lifts an owned copy', () => {
    const src = withBiscuitSlots({ ...chiralPart('flat'), id: 'p' }, [E]);
    const doc: SloydDocument = { ...createDocument('G'), boards: [src, { ...chiralPart('flat'), id: 'q', name: 'Other', position: [30, 0, 0] }] };
    const g = groupItems(doc, null, ['p', 'q'])!;
    const inDef = g.doc.definitions.flatMap((d) => d.boards);
    expect((inDef.find((b) => b.id === 'p') as Board).biscuitSlots).toEqual([E]);
    expect(inDef.filter((b) => 'biscuitSlots' in b).map((b) => b.id)).toEqual(['p']);
    const u = ungroupItem(g.doc, g.path)!;
    owned(u.doc.boards.find((b) => (b as Board).biscuitSlots) as Board, src);
    expect(u.doc.boards.filter((b) => 'biscuitSlots' in b)).toHaveLength(1);
  });

  it('Make Unique: the copy\'s part owns its slots', () => {
    const out = makeUniqueItem(twice(), 'i1')!;
    owned(out.definitions.find((d) => d.id === out.instances[1]!.definition)!.boards[0] as Board, d1Part(out));
  });

  it('a split definition (writeBackFlat) owns its slots', () => {
    const doc = twice();
    const before = flatDocument(doc).boards;
    const out = writeBackFlat(doc, before, before.map((b, k) => (k === 1 ? { ...b, material: 'oak' } : b)));
    expect(out.instances[1]!.definition).not.toBe('d1');
    owned(out.definitions.find((d) => d.id === out.instances[1]!.definition)!.boards[0] as Board, d1Part(out));
  });

  it('a slot-free part copied by each gains no key (G5)', () => {
    const doc = twice();
    const { biscuitSlots: _s, ...bare } = d1Part(doc);
    doc.definitions[0]!.boards[0] = bare as Board;
    expect('biscuitSlots' in (ungroupItem(doc, 'i0')!.doc.boards[0] as Board)).toBe(false);
    expect(makeUniqueItem(doc, 'i1')!.definitions.every((d) => d.boards.every((b) => !('biscuitSlots' in b)))).toBe(true);
  });
});

describe('biscuitSlots through the store (Duplicate, Copy in a row, Link, a shape-mate\'s patch)', () => {
  const s = () => useStore.getState();
  const side = (over: Partial<Board> = {}): Board => createBoard({ id: 'a', name: 'Side', length: 20, width: 6, thickness: 0.75, ...over });
  const setup = (doc: SloydDocument) => {
    useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
  };
  const values = (ss: readonly BiscuitSlot[]) => ss.map(({ id: _id, ...rest }) => rest);
  beforeEach(() => setup({ ...createDocument('T'), boards: [withBiscuitSlots(side(), [E, B])] }));

  it('Duplicate: fresh slot ids, equal values, no object shared; a slot-free copy has no key', () => {
    s().duplicateBoards(['a']);
    const [src, copy] = s().doc.boards as Board[];
    expect(values(copy!.biscuitSlots!)).toEqual(values(src!.biscuitSlots!));
    const ids = copy!.biscuitSlots!.map((x) => x.id);
    expect(ids.some((id) => id === 'e' || id === 't')).toBe(false);
    expect(new Set(ids).size).toBe(2);
    expect(copy!.biscuitSlots![0]).not.toBe(src!.biscuitSlots![0]);
    setup({ ...createDocument('T'), boards: [side()] });
    s().duplicateBoards(['a']);
    expect(s().doc.boards.map((b) => 'biscuitSlots' in b)).toEqual([false, false]);
  });

  it('Copy in a row: every copy carries the slots with fresh ids', () => {
    // `count` is the row's length, the original included.
    s().copyInRow(['a'], 3, 0, 1, 25);
    const boards = s().doc.boards as Board[];
    expect(boards).toHaveLength(3);
    const all = boards.flatMap((b) => b.biscuitSlots!.map((x) => x.id));
    expect(new Set(all).size).toBe(6);
    for (const b of boards.slice(1)) expect(values(b.biscuitSlots!)).toEqual(values(boards[0]!.biscuitSlots!));
  });

  it('Link: stored ONCE on the Shape, a copy per user', () => {
    setup({ ...createDocument('T'), boards: [withBiscuitSlots(side(), [E, B]), side({ id: 'b', name: 'Side 2', position: [0, 0, 10] })] });
    s().linkBoards(['a', 'b']);
    const doc = s().doc;
    expect(doc.shapes).toHaveLength(1);
    expect(doc.shapes[0]!.biscuitSlots).toEqual([E, B]);
    expect(doc.boards.map((b) => 'biscuitSlots' in b)).toEqual([false, false]);
    const users = worldParts(doc);
    expect(users.map((u) => u.biscuitSlots)).toEqual([[E, B], [E, B]]);
    expect(users[0]!.biscuitSlots![0]).not.toBe(users[1]!.biscuitSlots![0]);
  });

  describe('across a mirrored link: never in a shape-mate\'s patch', () => {
    const mirroredDoc = (): SloydDocument => ({
      ...createDocument('Mirrored'),
      shapes: [{ id: 's1', ...sharedOf(withBiscuitSlots(side(), [E, B])) }],
      boards: [
        { id: 'a', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
        { id: 'b', name: 'Right', position: [40, 0, 0], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
      ],
    });
    const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

    it('a slots patch on the MIRRORED user: the Shape gets it lowered, every user agrees', () => {
      s().replaceDocument(mirroredDoc());
      const edited = occ('b').biscuitSlots!.map((x) => (x.id === 'e' ? { ...x, depth: 0.4375 } : x));
      expect(() => s().updateBoard('b', { biscuitSlots: edited })).not.toThrow();
      expect(s().doc.shapes[0]!.biscuitSlots).toEqual(withBiscuitSlots(side(), [{ ...E, depth: 0.4375 }, B]).biscuitSlots);
      expect(occ('b').biscuitSlots).toEqual(edited);
      expect(occ('a').biscuitSlots).toEqual(s().doc.shapes[0]!.biscuitSlots);
    });

    it('a slots patch on the unmirrored user: the mirrored mate reads it flipped', () => {
      s().replaceDocument(mirroredDoc());
      const edited = occ('a').biscuitSlots!.map((x) => (x.id === 't' ? { ...x, depth: 0.375 } : x));
      s().updateBoard('a', { biscuitSlots: edited });
      expect(s().doc.shapes[0]!.biscuitSlots).toEqual(edited);
      expect(occ('b').biscuitSlots).toEqual(mirrorBiscuitSlots(edited, mirrorDim(occ('b')), occ('b')));
    });

    it('a removal writes no key on the Shape or any user', () => {
      s().replaceDocument(mirroredDoc());
      s().updateBoard('b', { biscuitSlots: undefined });
      expect('biscuitSlots' in s().doc.shapes[0]!).toBe(false);
      expect(worldParts(s().doc).every((b) => !('biscuitSlots' in b))).toBe(true);
    });
  });
});
