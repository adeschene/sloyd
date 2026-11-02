import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import type { Board, Mortise, RectTenon, SloydDocument } from '../document/document';

/** Apron tenons Task 1's owed write-back test (schema 37): `mortises` and `rectTenons` are SHARED (inv 45); a removal written
 *  through the store's ordinary edit path, the key present as `undefined`, leaves no key on the Shape (never `[]`, never
 *  `undefined`; inv 46's removal rule). */
const s = () => useStore.getState();
const m: Mortise = { id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const t: RectTenon = { id: 'r1', end: 'min', length: 1, width: 1, widthFrom: 'min', widthInset: 0.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.5 };
const leg = (over: Partial<Board> = {}) => createBoard({ id: 'a', name: 'Leg', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', ...over });
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

describe('mortises and rect tenons through the store and links (apron tenons spec §3)', () => {
  beforeEach(() => setup({ ...createDocument('T'), boards: [leg({ mortises: [m], rectTenons: [t] }), leg({ id: 'b', name: 'Leg 2', position: [10, 0, 0], mortises: [m], rectTenons: [t] })] }));

  it('linked: the Shape holds the mortise once; removing it as `undefined` through updateBoard leaves no key anywhere', () => {
    s().linkBoards(['a', 'b']);
    expect(s().doc.shapes).toHaveLength(1);
    expect(s().doc.shapes[0]!.mortises).toEqual([m]);
    s().updateBoard('a', { mortises: undefined });
    const doc = s().doc;
    expect('mortises' in doc.shapes[0]!).toBe(false);
    expect(worldParts(doc).every((p) => !('mortises' in p))).toBe(true);
    // The rect tenons were not touched, and are still shared by both users.
    expect(doc.shapes[0]!.rectTenons).toEqual([t]);
    s().updateBoard('b', { rectTenons: undefined });
    expect('rectTenons' in s().doc.shapes[0]!).toBe(false);
    expect(worldParts(s().doc).every((p) => !('rectTenons' in p))).toBe(true);
  });
});
