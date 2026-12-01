import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import type { Board, SloydDocument } from '../document/document';
import type { LooseFields } from '../document/looseTenonPlan';
import { plainDoorFrame } from '../document/looseTenonFixtures';
import { LOOSE_AGAIN_NOTHING, LOOSE_REMOVE_NOTHING } from '../document/looseTenonText';

/* Loose tenon again Task 5 (fu 901, spec §6): `looseTenonAgain` and `removeLooseTenons`: ONE `edit` each; null when exploded,
 * gesturing, or for a stale id; a refusal returns its sentence and writes nothing. */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const AUTO: LooseFields = { thickness: null, width: null, depth: null, count: null, domino: null, material: null };
const ALL = ['stile-l', 'stile-r', 'rail-b', 'rail-t'];
const mortises = () => (s().doc.boards as Board[]).reduce((n, b) => n + (b.mortises?.length ?? 0), 0);

beforeEach(() => { setup(plainDoorFrame()); s().looseTenonButts(ALL, AUTO); useStore.setState({ past: [], future: [] }); });

describe('looseTenonAgain and removeLooseTenons (fu 901)', () => {
  it('Again: ONE undo entry, the note, one undo restores the document', () => {
    const before = s().doc;
    const r = s().looseTenonAgain(ALL, AUTO);
    expect(r).toMatchObject({ joints: 4, skipped: 0, note: 'Loose-tenoned 4 joints again.' });
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('Remove: ONE undo entry, every mortise gone, one undo restores', () => {
    const before = s().doc;
    expect(s().removeLooseTenons(ALL)).toMatchObject({ mortises: 8, joints: 4, note: 'Removed 8 loose-tenon mortises from 4 joints.' });
    expect(mortises()).toBe(0);
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('refusals return their sentence and write nothing', () => {
    expect(s().removeLooseTenons(ALL)).not.toBeNull();
    const doc = s().doc;
    expect(s().looseTenonAgain(ALL, AUTO)).toBe(LOOSE_AGAIN_NOTHING);
    expect(s().removeLooseTenons(ALL)).toBe(LOOSE_REMOVE_NOTHING);
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(1);
  });

  it('exploded, gesturing, or a stale id: null and nothing done', () => {
    const doc = s().doc;
    useStore.setState({ explode: 0.5 });
    expect(s().looseTenonAgain(ALL, AUTO)).toBeNull();
    expect(s().removeLooseTenons(ALL)).toBeNull();
    useStore.setState({ explode: 0, gesturing: true });
    expect(s().looseTenonAgain(ALL, AUTO)).toBeNull();
    expect(s().removeLooseTenons(ALL)).toBeNull();
    useStore.setState({ gesturing: false });
    expect(s().looseTenonAgain([...ALL, 'gone'], AUTO)).toBeNull();
    expect(s().removeLooseTenons([...ALL, 'gone'])).toBeNull();
    expect(s().doc).toBe(doc);
    expect(s().past.length).toBe(0);
  });
});
