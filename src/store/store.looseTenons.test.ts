import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import type { Board, SloydDocument } from '../document/document';
import type { LooseFields } from '../document/looseTenonPlan';
import { plainDoorFrame } from '../document/looseTenonFixtures';

/*
 * Loose tenons Task 6: the store action `looseTenonButts` (`biscuitButts`' gates): ONE `edit` (one undo entry); a plan that
 * joins nothing writes nothing; exploded is a silent no-op; a stale id is null.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null };
const ALL = ['stile-l', 'stile-r', 'rail-b', 'rail-t'];

beforeEach(() => setup(plainDoorFrame()));

describe('looseTenonButts', () => {
  it('ONE undo entry removes every planned mortise; redo restores them', () => {
    const before = s().doc;
    const r = s().looseTenonButts(ALL, AUTO);
    expect(r).toMatchObject({ joints: 4, skipped: 0 });
    expect(s().past.length).toBe(1);
    expect((s().doc.boards as Board[]).every((b) => (b.mortises?.length ?? 0) > 0)).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
    s().redo();
    expect((s().doc.boards as Board[]).every((b) => (b.mortises?.length ?? 0) > 0)).toBe(true);
  });

  it('a second press on a loose-tenoned frame joins nothing and adds no undo entry', () => {
    s().looseTenonButts(ALL, AUTO);
    const doc = s().doc;
    const past = s().past.length;
    const r = s().looseTenonButts(ALL, AUTO);
    expect(r).toMatchObject({ joints: 0 });
    expect(typeof r === 'object' && r !== null && r.note).toContain('Nothing loose-tenoned.');
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(past);
  });

  it('a plan that skips every joint writes nothing and adds no undo entry', () => {
    // A typed Count of 24 leaves each 2 1/2" joint too short for a tenon: every joint skips.
    const before = s().doc;
    const r = s().looseTenonButts(ALL, { ...AUTO, count: 24 });
    expect(r).toMatchObject({ joints: 0, skipped: 4 });
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('exploded is a silent no-op', () => {
    useStore.setState({ explode: 1 });
    const before = s().doc;
    expect(s().looseTenonButts(ALL, AUTO)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('a stale id is null and nothing changes', () => {
    const before = s().doc;
    expect(s().looseTenonButts([...ALL, 'gone'], AUTO)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });
});
