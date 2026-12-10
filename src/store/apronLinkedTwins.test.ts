import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, migrateDocument } from '../document/document';
import { linkByRole } from '../document/roleLinks';
import { apronOf } from '../document/aprons';
import { stretcherPlan } from '../document/stretchers';
import { worldParts } from '../document/tree';
import { mirrorPart } from '../document/frames';
import type { SloydDocument } from '../document/types';

/**
 * Code review R10: two posts linked as ONE Shape, the second turned 180° (the stool's twins' link). The first leg's new
 * rows reach the second through the Shape, so the second must be judged with them in it — and REUSE them, as Add stretcher
 * does (it re-reads each leg from the trial document). Add apron read the legs as they were, met its own copies and refused.
 */
const s = () => useStore.getState();
const post = (id: string, x: number, rotation: 0 | 180 = 0) =>
  createBoard({ id, name: id, length: 28, width: 1.5, thickness: 1.5, posture: 'upright', rotation, position: [x, 0, 0] });
function twins(): SloydDocument {
  const raw = migrateDocument({ ...createDocument('Twins'), boards: [post('A', -6), post('B', 6, 180)] });
  const doc = linkByRole(raw, new Map(raw.boards.map((b) => [b.id, 'post'])));
  expect(doc.shapes).toHaveLength(1);   // the fixture is what it claims: one Shape, two users
  return doc;
}
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const ids: [string, string] = ['A', 'B'];
const seatedApron = () => {
  const w = worldParts(s().doc);
  const apron = w.find((b) => b.id !== 'A' && b.id !== 'B')!;
  return apronOf(w, apron, s().doc.bandTypes);
};

describe('Add apron over two legs sharing one Shape, one turned 180° (code review R10)', () => {
  it('the stretcher planner already plans it (the reference)', () => {
    expect(typeof stretcherPlan(twins(), ids, { height: 10, size: 1, diameter: 5 / 8 })).toBe('object');
  });
  it('a dowelled apron is added, seated at both ends, one undo entry', () => {
    setup(twins());
    expect(s().addApron(ids, { top: 20, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 })).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(seatedApron()?.seated).toBe(true);
  });
  it('a tenoned apron is added, seated at both ends, one undo entry', () => {
    setup(twins());
    expect(s().addApron(ids, { joint: 'tenons', top: 20, width: 3, thickness: 0.75, tenon: 0.25, tenonLength: 1, offset: 0 })).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(seatedApron()?.seated).toBe(true);
  });
});

/**
 * fu 736 (closed by R10's trial read above, pinned here): two posts linked as ONE Shape, the second its MIRROR (a stored
 * `mirrored: true` user, as Generate's `linkByRole` makes one). Each post carries a handed dado near its foot, so the mirror
 * is a different part and the link really is a mirrored one. Before R10 Add apron refused both joints with the second leg's
 * own copy of the first end's mortise or rows (`… would meet another mortise` / `… another hole`).
 */
function mirroredTwins(): SloydDocument {
  const a = createBoard({ id: 'A', name: 'A', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [-6, 0, 0],
    cuts: [{ id: 'c1', face: 'thickness', from: 'max', across: 'width', offset: 2, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0.5 }] });
  const m = mirrorPart(a);
  const raw = migrateDocument({ ...createDocument('Mirrored twins'), boards: [a, { ...m, id: 'B', name: 'B', position: [6, 0, 0] }] });
  const doc = linkByRole(raw, new Map(raw.boards.map((x) => [x.id, 'post'])));
  expect(doc.shapes).toHaveLength(1);   // one Shape, two users…
  expect(doc.boards.find((x) => x.id === 'B')).toMatchObject({ mirrored: true });   // …the second a MIRRORED user
  return doc;
}

describe('Add apron over two legs sharing one Shape, one its mirror (fu 736)', () => {
  it('a dowelled apron is added, seated at both ends, one undo entry', () => {
    setup(mirroredTwins());
    expect(s().addApron(ids, { top: 20, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 })).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(seatedApron()?.seated).toBe(true);
  });
  it('a tenoned apron is added, seated at both ends, one undo entry', () => {
    setup(mirroredTwins());
    expect(s().addApron(ids, { joint: 'tenons', top: 20, width: 3, thickness: 0.75, tenon: 0.25, tenonLength: 1, offset: 0 })).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(seatedApron()?.seated).toBe(true);
  });
});
