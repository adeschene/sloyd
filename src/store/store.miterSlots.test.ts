import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import { sharedOf } from '../document/links';
import { mirrorDim } from '../document/frames';
import { mirrorMiterSlots, withMiterSlots } from '../document/miterSlots';
import type { Board, MiterSlot, ShapedBoard, SloydDocument } from '../document/document';

/** Splined miters Task 2 (spec §3 "Links", inv 45): `miterSlots` is SHARED, never in a shape-mate's patch (fu 505/672), and
 *  copied with fresh ids by Duplicate (inv 33). */
const s = () => useStore.getState();
const lo: MiterSlot = { id: 'k1', end: 'min', stationFrom: 'min', station: 0.5, long: 2, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.25 };
const hi: MiterSlot = { ...lo, id: 'k2', end: 'max', stationFrom: 'max', station: 1 };
const side = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Side', length: 20, width: 6, thickness: 0.75, ...over });
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

beforeEach(() => setup({ ...createDocument('T'), boards: [withMiterSlots(side(), [lo, hi])] }));

describe('miterSlots through the store', () => {
  it('Duplicate: the copy\'s slot ids are fresh, its values equal, no object shared; a slot-free copy has no key', () => {
    s().duplicateBoards(['a']);
    const [src, copy] = s().doc.boards as Board[];
    expect(copy!.miterSlots!.map(({ id: _id, ...rest }) => rest)).toEqual(src!.miterSlots!.map(({ id: _id, ...rest }) => rest));
    const ids = copy!.miterSlots!.map((x) => x.id);
    expect(ids.some((id) => id === 'k1' || id === 'k2')).toBe(false);
    expect(new Set(ids).size).toBe(2);
    expect(copy!.miterSlots).not.toBe(src!.miterSlots);
    expect(copy!.miterSlots![0]).not.toBe(src!.miterSlots![0]);
    setup({ ...createDocument('T'), boards: [side()] });
    s().duplicateBoards(['a']);
    expect(s().doc.boards.map((b) => 'miterSlots' in b)).toEqual([false, false]);
  });

  it('linkBoards: stored ONCE on the Shape, a copy per user', () => {
    setup({ ...createDocument('T'), boards: [withMiterSlots(side(), [lo, hi]), side({ id: 'b', name: 'Side 2', position: [0, 0, 10] })] });
    s().linkBoards(['a', 'b']);
    const doc = s().doc;
    expect(doc.shapes).toHaveLength(1);
    expect(doc.shapes[0]!.miterSlots).toEqual([lo, hi]);
    expect(doc.boards.map((b) => 'miterSlots' in b)).toEqual([false, false]);
    const users = worldParts(doc);
    expect(users.map((u) => u.miterSlots)).toEqual([[lo, hi], [lo, hi]]);
    expect(users[0]!.miterSlots![0]).not.toBe(users[1]!.miterSlots![0]);
  });
});

describe('miterSlots across a mirrored link: never in a shape-mate\'s patch (fu 505/672)', () => {
  const mirroredDoc = (): SloydDocument => ({
    ...createDocument('Mirrored'),
    shapes: [{ id: 's1', ...sharedOf(withMiterSlots(side(), [lo, hi])) }],
    boards: [
      { id: 'a', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' } satisfies ShapedBoard,
      { id: 'b', name: 'Right', position: [40, 0, 0], rotation: 0, shape: 's1', mirrored: true } satisfies ShapedBoard,
    ],
  });
  const shape = () => s().doc.shapes[0]!;
  const occ = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;

  it('updateBoard with a slots patch on the MIRRORED user does not throw; the Shape gets it lowered, every user agrees', () => {
    s().replaceDocument(mirroredDoc());
    const edited = occ('b').miterSlots!.map((x) => (x.id === 'k1' ? { ...x, depth: 0.375 } : x));
    expect(() => s().updateBoard('b', { miterSlots: edited })).not.toThrow();
    expect(shape().miterSlots).toEqual([{ ...lo, depth: 0.375 }, hi]);
    expect(occ('b').miterSlots).toEqual(edited);
    expect(occ('a').miterSlots).toEqual(shape().miterSlots);
  });

  it('updateBoard with a slots patch on the unmirrored user: the mirrored mate reads it flipped', () => {
    s().replaceDocument(mirroredDoc());
    const edited = occ('a').miterSlots!.map((x) => (x.id === 'k2' ? { ...x, depth: 0.375 } : x));
    expect(() => s().updateBoard('a', { miterSlots: edited })).not.toThrow();
    expect(shape().miterSlots).toEqual(edited);
    expect(occ('b').miterSlots).toEqual(mirrorMiterSlots(edited, mirrorDim(occ('b'))));
  });

  it('a removal through updateBoard writes no key on the Shape or any user', () => {
    s().replaceDocument(mirroredDoc());
    s().updateBoard('b', { miterSlots: [] });
    expect('miterSlots' in shape()).toBe(false);
    expect(worldParts(s().doc).every((p) => !('miterSlots' in p))).toBe(true);
  });
});
