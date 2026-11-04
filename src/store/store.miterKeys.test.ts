import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import { sharedOf } from '../document/links';
import { mirrorDim } from '../document/frames';
import { mirrorMiterKeys, withMiterKeys } from '../document/miterKeys';
import { miterCut } from '../document/angleCuts';
import type { Board, MiterKey, ShapedBoard, SloydDocument } from '../document/document';

/** Keyed miters Task 2 (spec §3 "Links", inv 45): `miterKeys` is SHARED, never in a shape-mate's patch (fu 505/672's list),
 *  and copied with fresh ids by Duplicate (inv 33). */
const s = () => useStore.getState();
const lo: MiterKey = { id: 'k1', end: 'min', line: 'thickness', from: 'min', at: 0.25, kerf: 0.125, depth: 0.375 };
const hi: MiterKey = { ...lo, id: 'k2', end: 'max', from: 'max', at: 0.125 };
/** A frame rail mitered at both ends (each miter slopes along width; the corner's edge runs along thickness). */
const side = (over: Partial<Board> = {}): Board => {
  const b = createBoard({ id: 'a', name: 'Side', length: 20, width: 2.5, thickness: 0.75, ...over });
  return { ...b, angleCuts: [
    { id: 'm1', ...miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: 1 }, b) },
    { id: 'm2', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, b) },
  ] };
};
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

beforeEach(() => setup({ ...createDocument('T'), boards: [withMiterKeys(side(), [lo, hi])] }));

describe('miterKeys through the store', () => {
  it('Duplicate: the copy\'s kerf ids are fresh, its values equal, no object shared; a key-free copy has no key', () => {
    s().duplicateBoards(['a']);
    const [src, copy] = s().doc.boards as Board[];
    expect(copy!.miterKeys!.map(({ id: _id, ...rest }) => rest)).toEqual(src!.miterKeys!.map(({ id: _id, ...rest }) => rest));
    const ids = copy!.miterKeys!.map((x) => x.id);
    expect(ids.some((id) => id === 'k1' || id === 'k2')).toBe(false);
    expect(new Set(ids).size).toBe(2);
    expect(copy!.miterKeys).not.toBe(src!.miterKeys);
    expect(copy!.miterKeys![0]).not.toBe(src!.miterKeys![0]);
    setup({ ...createDocument('T'), boards: [side()] });
    s().duplicateBoards(['a']);
    expect(s().doc.boards.map((b) => 'miterKeys' in b)).toEqual([false, false]);
  });

  it('linkBoards: stored ONCE on the Shape, a copy per user', () => {
    setup({ ...createDocument('T'), boards: [withMiterKeys(side(), [lo, hi]), side({ id: 'b', name: 'Side 2', position: [0, 0, 10] })] });
    s().linkBoards(['a', 'b']);
    const doc = s().doc;
    expect(doc.shapes).toHaveLength(1);
    expect(doc.shapes[0]!.miterKeys).toEqual([lo, hi]);
    expect(doc.boards.map((b) => 'miterKeys' in b)).toEqual([false, false]);
    const users = worldParts(doc);
    expect(users.map((u) => u.miterKeys)).toEqual([[lo, hi], [lo, hi]]);
    expect(users[0]!.miterKeys![0]).not.toBe(users[1]!.miterKeys![0]);
  });
});

describe('miterKeys across a mirrored link: never in a shape-mate\'s patch (fu 505/672)', () => {
  const mirroredDoc = (): SloydDocument => ({
    ...createDocument('Mirrored'),
    shapes: [{ id: 's1', ...sharedOf(withMiterKeys(side(), [lo, hi])) }],
    boards: [
      { id: 'a', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
      { id: 'b', name: 'Right', position: [40, 0, 0], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
    ],
  });
  const shape = () => s().doc.shapes[0]!;
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

  it('updateBoard with a kerfs patch on the MIRRORED user does not throw; the Shape gets it lowered, every user agrees', () => {
    s().replaceDocument(mirroredDoc());
    const edited = occ('b').miterKeys!.map((x) => (x.id === 'k1' ? { ...x, depth: 0.5 } : x));
    expect(() => s().updateBoard('b', { miterKeys: edited })).not.toThrow();
    expect(shape().miterKeys).toEqual([{ ...lo, depth: 0.5 }, hi]);
    expect(occ('b').miterKeys).toEqual(edited);
    expect(occ('a').miterKeys).toEqual(shape().miterKeys);
  });

  it('updateBoard with a kerfs patch on the unmirrored user: the mirrored mate reads it flipped', () => {
    s().replaceDocument(mirroredDoc());
    const edited = occ('a').miterKeys!.map((x) => (x.id === 'k2' ? { ...x, depth: 0.5 } : x));
    expect(() => s().updateBoard('a', { miterKeys: edited })).not.toThrow();
    expect(shape().miterKeys).toEqual(edited);
    expect(occ('b').miterKeys).toEqual(mirrorMiterKeys(edited, mirrorDim(occ('b'))));
  });

  it('a removal through updateBoard writes no key on the Shape or any user', () => {
    s().replaceDocument(mirroredDoc());
    s().updateBoard('b', { miterKeys: [] });
    expect('miterKeys' in shape()).toBe(false);
    expect(worldParts(s().doc).every((p) => !('miterKeys' in p))).toBe(true);
  });
});
