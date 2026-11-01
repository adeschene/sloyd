import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, snapPointsFor, worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { applyBoxJoints, boxJointPlan } from '../document/boxJoints';
import { BOX_NO_CORNER, BOX_WIDTH_POSITIVE } from '../document/boxJointText';

/**
 * Box joints Task 4: the store action. The planner decides every refusal before `edit()`; the write is ONE `edit` (one
 * undo entry), then held points are re-judged (inv 24); refused while exploded (inv 47) or gesturing.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};

/** The Task 3 drawer, `butt` corners (the sides run the full depth): 1/2" stock, 4" tall, inside 12 x 16. */
function drawerParts(): Board[] {
  const t = 0.5, h = 4, iw = 12, id = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: t, position: [t, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * t, width: h, thickness: t, position: [x, 0, 0] });
  return [fb('f', 'Front', 0), fb('b', 'Back', id + t), side('l', 'Side left', 0), side('r', 'Side right', iw + t)];
}
const drawer = (): SloydDocument => ({ ...createDocument('Drawer'), boards: drawerParts() });
const IDS = ['f', 'b', 'l', 'r'];

beforeEach(() => setup(drawer()));

describe('boxJointCorners (box joints spec §6)', () => {
  it('the drawer: ONE undo entry; undo restores the before exactly', () => {
    const before = s().doc;
    expect(s().boxJointCorners(IDS, 0.5, false)).toBeNull();
    expect(s().past.length).toBe(1);
    expect(s().doc).not.toEqual(before);
    expect((s().doc.boards as Board[]).every((b) => b.cuts.length > 0)).toBe(true);
    s().undo();
    expect(s().doc).toEqual(before);
    expect(s().past.length).toBe(0);
  });

  it('a held tape point on a Front end the joint moves is dropped (inv 24: judgeHeld runs after the edit)', () => {
    const front = worldParts(s().doc).find((b) => b.id === 'f')!;
    // A point of the Front that the finished joint no longer offers (a notch swallows it), found on a trial copy.
    const plan = boxJointPlan(s().doc, IDS, { width: 0.5, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    const after = worldParts(applyBoxJoints(s().doc, plan)).find((b) => b.id === 'f')!;
    const afterPoints = snapPointsFor(after);
    const gone = snapPointsFor(front).find((q) => !afterPoints.some((r) => r.kind === q.kind && r.at.every((v, i) => Math.abs(v - q.at[i]!) <= 1e-9)));
    expect(gone).toBeDefined();
    useStore.setState({ tapeAnchor: gone! });
    expect(s().boxJointCorners(IDS, 0.5, false)).toBeNull();
    expect(s().tapeAnchor).toBeNull();
  });

  it('a refusal returns the planner sentence and pushes nothing', () => {
    const before = s().doc;
    expect(s().boxJointCorners(['f', 'b'], 0.5, false)).toBe(BOX_NO_CORNER);
    expect(s().boxJointCorners(IDS, 0, false)).toBe(BOX_WIDTH_POSITIVE);
    expect(s().past.length).toBe(0);
    expect(s().doc).toBe(before);
  });

  it('while exploded: null and nothing changes', () => {
    const before = s().doc;
    s().setExplode(0.5);
    expect(s().boxJointCorners(IDS, 0.5, false)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
    // A refusing input is not answered either: the guard comes before the planner (edit() alone would not do this).
    expect(s().boxJointCorners(['f', 'b'], 0.5, false)).toBeNull();
  });

  it('while gesturing: null and nothing changes', () => {
    const before = s().doc;
    useStore.setState({ gesturing: true });
    expect(s().boxJointCorners(IDS, 0.5, false)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });

  it('a stale id: null and nothing changes', () => {
    const before = s().doc;
    expect(s().boxJointCorners([...IDS, 'gone'], 0.5, false)).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });
});

describe('boxJointCorners on an uneven drawer (uneven corners spec §4.1, §4.2; plan Task 8)', () => {
  /** The drawer above, 5-1/4" tall, its Front 1/2" past the sides below and 1" above. */
  const uneven = (): SloydDocument => ({
    ...drawer(),
    boards: drawerParts().map((b) => ({ ...b, width: 5.25, ...(b.id === 'f' ? { width: 6.75, position: [0.5, -0.5, 0] as [number, number, number] } : {}) })),
  });
  /** Every part's notches, ids dropped, sorted: what a re-plan must reproduce. */
  const notches = (doc: SloydDocument) => worldParts(doc).map((b) => b.cuts.map(({ id: _, ...c }) => c).sort((x, y) => x.offset - y.offset));

  it('runs; a re-plan in place replaces the set (the same notches), ONE undo entry each; undo restores each before', () => {
    setup(uneven());
    const before = s().doc;
    expect(s().boxJointCorners(IDS, 0.75, false)).toBeNull();
    expect(s().past.length).toBe(1);
    const once = s().doc;
    expect(notches(once).every((c) => c.length > 0)).toBe(true);
    expect(s().boxJointCorners(IDS, 0.75, false)).toBeNull();
    expect(s().past.length).toBe(2);
    expect(notches(s().doc)).toEqual(notches(once));
    expect(worldParts(s().doc).map((b) => [b.length, b.width, ...b.position])).toEqual(worldParts(once).map((b) => [b.length, b.width, ...b.position]));
    s().undo();
    expect(s().doc).toEqual(once);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('an even count refuses before edit(): the sentence, nothing pushed', () => {
    setup(uneven());
    const before = s().doc;
    // 5-1/4" at 7/16" is 12 fingers, an even count.
    expect(s().boxJointCorners(IDS, 7 / 16, false)).toMatch(/^Front and Side left need an odd number of fingers/);
    expect(s().doc).toBe(before);
    expect(s().past.length).toBe(0);
  });
});
