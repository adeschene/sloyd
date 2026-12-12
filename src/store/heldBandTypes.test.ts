import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BandType, Board, Mortise, SloydDocument } from '../document/document';

/*
 * fu 783: the store's held-point survival test (`dropHeldIfGone`) reads a part's snap points with the document's band types, and
 * a band type edit (Materials & prices' `applyMaterials`) re-judges held points. Snap points do not change with band types today
 * (snapPoints.bandTypes.test.ts), so the calls are pinned: the store's reader is wrapped and its band type argument recorded. Since
 * fu 349 that reader is `sectionSnapPointsFor(board, section, bandTypes)` (it passes them on to `snapPointsFor`, one line in capSnaps.ts).
 */
const calls = vi.hoisted(() => [] as unknown[]);
vi.mock('../document/document', async (orig) => {
  const m = await orig<typeof import('../document/document')>();
  return {
    ...m,
    sectionSnapPointsFor: (b: Board, sec: Parameters<typeof m.sectionSnapPointsFor>[1], t?: readonly BandType[]) => {
      calls.push(t);
      return m.sectionSnapPointsFor(b, sec, t);
    },
  };
});
const { useStore } = await import('./store');
const { createBoard, createDocument, snapPointsFor } = await import('../document/document');
const s = () => useStore.getState();

const tape: BandType = { id: 't', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0, tapeWidth: 1, pricePerFoot: null };
const m: Mortise = { id: 'mo', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 1, long: 2, short: 0.25, depth: 0.375 };
beforeEach(() => {
  const doc: SloydDocument = { ...createDocument('Held'), bandTypes: [tape],
    boards: [{ ...createBoard({ id: 'P', name: 'Rail', length: 20, width: 2.5, thickness: 0.75 }), bands: [{ side: { across: 'width', from: 'max' }, type: 't' }], mortises: [m] }] };
  s().replaceDocument(doc);
  // Hold a real point of the part (its first), as the tape tool would.
  useStore.setState({ tapeAnchor: snapPointsFor(s().doc.boards[0] as Board, s().doc.bandTypes)[0]! });
  calls.length = 0;
});

describe('held points are judged with the band types (fu 783)', () => {
  it('an edit to the part judges them with the document\'s band types', () => {
    s().updateBoard('P', { length: 21 });
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((t) => t === s().doc.bandTypes)).toBe(true);
  });
  it('a band type edit in Materials & prices re-judges them, with the NEW band types', () => {
    const thicker: BandType = { ...tape, thickness: 0.04 };
    s().applyMaterials([], undefined, [thicker]);
    expect(s().doc.bandTypes[0]!.thickness).toBe(0.04);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((t) => t === s().doc.bandTypes)).toBe(true);
  });
});
