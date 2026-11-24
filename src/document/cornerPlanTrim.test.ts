import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument, migrateDocument } from './document';
import { dovetailPlan } from './dovetails';
import { boxJointPlan } from './boxJoints';
import { dovetailHoleInTheWay } from './dovetailText';
import { boxHoleInTheWay } from './boxJointText';
import { worldParts } from './tree';
import type { Board, HoleRow, SloydDocument } from './types';

/**
 * Code review R11 (A-1): a corner plan that SHRINKS an end (the half-blind tails inset; a box-joint end overrunning the
 * other part's outside face by up to TOUCH) rebases the part's hole rows with `resizeEnd`, and a row in the trimmed wood came
 * out with a NEGATIVE station — malformed, so the loader DROPPED it on the next load (a drilled hole silently gone). The
 * planner now refuses, as `tenonGrow` and Level the ends do (`storableRow`, `storableMortise`, `storableBiscuitSlot`), before
 * any mutation (inv 41): the store returns the sentence, keeps the SAME document and pushes no undo entry.
 */
const load = (d: object): SloydDocument => migrateDocument(JSON.parse(JSON.stringify(d)));
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });

/** A drawer before its corners: Front/Back between the sides; each side's length MAX end at z 0 (rotation 90). */
function drawer(side: Partial<Board> = {}, sideAt: { length?: number; z?: number } = {}): SloydDocument {
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 0, z] });
  const sd = (id: string, name: string, x: number, extra: Partial<Board>, len = 17.5, z = 0) =>
    createBoard({ id, name, posture: 'on-edge', rotation: 90, length: len, width: 6, thickness: 0.5, position: [x, 0, z], ...extra });
  return load({ ...createDocument('Drawer'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.75), sd('l', 'Side left', 0, side, sideAt.length, sideAt.z), sd('r', 'Side right', 12.5, {})] });
}
const IDS = ['f', 'b', 'l', 'r'];
/** A 1/8" through hole on the side's broad face, `station` from its z-0 end (length MAX). */
const row = (station: number, diameter = 0.125): HoleRow => ({
  id: 'h1', face: 'thickness', from: 'min', diameter, depth: 'through', along: 'length', alongFrom: 'max', station, count: 1, pitch: 0, acrossFrom: 'min', inset: 3,
});

describe('a corner plan never stores a feature the trim cut away (R11 A-1)', () => {
  it('half-blind dovetails: a hole in the side end the lap trims refuses with the hole sentence (pure)', () => {
    expect(dovetailPlan(drawer({ holes: [row(0.1)] }), IDS, { slope: 8, count: null, swap: false, joint: 'half-blind' })).toBe(dovetailHoleInTheWay('Side left'));
  });
  it('the same through the store: refused, the same document, no undo entry', () => {
    setup(drawer({ holes: [row(0.1)] }));
    const before = s().doc;
    expect(s().dovetailCorners(IDS, 8, null, false, 'half-blind')).toBe(dovetailHoleInTheWay('Side left'));
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
  });
  it('control: a hole clear of the trimmed wood plans, and the written document reloads with it', () => {
    setup(drawer({ holes: [row(1)] }));
    expect(s().dovetailCorners(IDS, 8, null, false, 'half-blind')).toBeNull();
    const l = worldParts(s().doc).find((b) => b.id === 'l')!;
    expect(l.holes).toHaveLength(1);
    expect(l.holes[0]!.station).toBeCloseTo(0.75, 12);
    expect(load(s().doc).boards).toEqual(s().doc.boards);
  });
  it('box joints: a side end overrunning the front by 1/32" (within TOUCH) is trimmed; a 1/64" hole in that sliver refuses', () => {
    const d = drawer({ holes: [row(0.01, 1 / 64)] }, { length: 17.5 + 1 / 32, z: -1 / 32 });
    expect(boxJointPlan(d, IDS, { width: 0.5, swap: false })).toBe(boxHoleInTheWay('Side left'));
  });
  it('box joints control: the same overrun with the hole past the finger zone plans', () => {
    const d = drawer({ holes: [row(1, 1 / 64)] }, { length: 17.5 + 1 / 32, z: -1 / 32 });
    expect(typeof boxJointPlan(d, IDS, { width: 0.5, swap: false })).toBe('object');
  });
});
