import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument } from '../document/document';
import type { Board, HoleRow, SloydDocument } from '../document/document';

// fu 1106 final review, Critical 1: a hole edit that drops a socket pin must drop its stop too (the loader drops a row whose
// `pinDepth` has no pin), or "Remove pin" in the Holes panel loses the socket on the next load.
const ROW: HoleRow = {
  id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 1, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width', pinFrom: 'min', pinDepth: 1.5,
};

describe('a hole edit that drops the pin drops its stop', () => {
  it('Remove pin (the Holes panel\'s destructure of the old keys) keeps the row through a reload', () => {
    const doc: SloydDocument = { ...createDocument('P'), boards: [createBoard({ id: 'post', name: 'Post', length: 20, width: 2, thickness: 2, holes: [ROW] })] };
    useStore.getState().replaceDocument(doc);
    const { id: _id, pinDiameter: _d, pinAt: _a, pinAcross: _c, pinFrom: _f, pegMaterial: _w, ...rest } = ROW;
    expect(useStore.getState().updateHoleRows('post', [{ rowId: 's', next: rest }])).toBeNull();
    const row = (useStore.getState().doc.boards[0] as Board).holes[0]!;
    expect('pinDepth' in row).toBe(false);
    const back = migrateDocument(JSON.parse(JSON.stringify(useStore.getState().doc)));
    expect((back.boards[0] as Board).holes).toHaveLength(1);
  });
});
