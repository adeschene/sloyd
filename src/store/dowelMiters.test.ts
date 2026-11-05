import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { FRAME, frameParts } from '../document/splineFixtures';
import type { DowelFields } from '../document/dowelledMiters';
import { DOWEL_COUNT } from '../document/dowelText';

/** Dowelled miters Task 7: the store action (spec §7.4). Every refusal is decided before edit(); the write is ONE undo entry. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const AUTO: DowelFields = { count: null, diameter: null, depth: null };

beforeEach(() => setup(docOf(frameParts())));

describe('dowelMiters (spec §7.4)', () => {
  it('dowels the four frame corners in ONE undo entry', () => {
    const r = s().dowelMiters(FRAME, AUTO);
    expect(r).toMatchObject({ corners: 4, perCorner: expect.any(Number) });
    expect(s().past.length).toBe(1);
    expect(s().doc.boards.some((b) => (b as Board).holes.length > 0)).toBe(true);
  });

  it('undo restores the exact prior document in one step (Review Focus 3)', () => {
    const before = structuredClone(s().doc);
    const ref = s().doc;
    s().dowelMiters(FRAME, AUTO);
    expect(s().doc).not.toEqual(before);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(s().doc).toBe(ref);
    expect(s().past.length).toBe(0);
    s().redo();
    expect(s().doc).not.toEqual(before);
  });

  it('exploded is a silent no-op with no entry', () => {
    const before = s().doc;
    s().setExplode(0.5);
    expect(s().dowelMiters(FRAME, AUTO)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('a refusal returns the sentence and makes no entry; the document is untouched', () => {
    const before = s().doc;
    expect(s().dowelMiters(FRAME, { ...AUTO, count: 9 })).toBe(DOWEL_COUNT);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('a stale id is a silent no-op', () => {
    const before = s().doc;
    expect(s().dowelMiters(['L', 'nope'], AUTO)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('dowelling twice refuses the second (already dowelled), one entry only', () => {
    s().dowelMiters(FRAME, AUTO);
    const r = s().dowelMiters(FRAME, AUTO);
    expect(typeof r).toBe('string');
    expect(s().past.length).toBe(1);
  });
});
