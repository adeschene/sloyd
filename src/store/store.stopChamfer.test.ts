import { describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import type { AngleCut, Board, ProfileCut, ProfileEnd, Shape, SloydDocument, StoredBoard } from '../document/types';
import { worldParts } from '../document/tree';
import { chamferCut, type ChamferEdge } from '../document/angleCuts';
import { stoppedChamferOf } from '../document/profiles';
import { woodVolume } from '../document/weight';
import { featuredCases } from '../document/featuredJointFixtures';
import { dovetailMoveClear } from '../document/dovetailText';

// fu 894 (stop-chamfer spec S7): Stop it is ONE write, ONE undo entry, in each user's own hand.
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const docOf = (boards: StoredBoard[], extra: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('T'), boards, ...extra });
const EDGE: ChamferEdge = { face: 'width', from: 'max', along: 'thickness', alongFrom: 'max' };
const chamfer = (b: Pick<Board, 'length' | 'width' | 'thickness'>, e: ChamferEdge = EDGE, legFace = 0.25, legAlong = 0.5): AngleCut =>
  ({ ...chamferCut({ ...e, legFace, legAlong }, b), id: 'a1' });
const top = (extra: Partial<Board> = {}): Board => {
  const b = createBoard({ id: 't', name: 'Top', length: 30, width: 12, thickness: 1 });
  return { ...b, angleCuts: [chamfer(b)], ...extra };
};
const endToEnd = (p: ProfileCut): ProfileCut => {
  const side = (p.run as { start: ProfileEnd }).start.side;
  return { ...p, run: { start: { side, through: 'min' }, end: { side: { ...side }, through: 'max' } } };
};
/** `p` removes exactly the wood `cut` does from `b` (End to end; both together remove no more than either). */
const sameWood = (b: Board, cut: AngleCut, p: ProfileCut) => {
  const plain = { ...b, angleCuts: [], profiles: [] };
  const v = woodVolume({ ...plain, angleCuts: [cut] });
  expect(woodVolume({ ...plain, profiles: [endToEnd(p)] })).toBeCloseTo(v, 9);
  expect(woodVolume({ ...plain, angleCuts: [cut], profiles: [endToEnd(p)] })).toBeCloseTo(v, 9);
};

describe('stopChamfer (fu 894)', () => {
  it('replaces the Angles row with the stopped profile in ONE undo entry; undo restores the row exactly, redo re-applies', () => {
    setup(docOf([top()]));
    const before = s().doc;
    const want = stoppedChamferOf(part('t'), part('t').angleCuts[0]!)!;
    expect(s().stopChamfer('t', 'a1')).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(part('t').angleCuts).toEqual([]);
    expect(part('t').profiles).toHaveLength(1);
    const { id, ...rest } = part('t').profiles[0]!;
    expect(id).toBeTruthy();
    expect(rest).toEqual(want);
    expect(rest).toMatchObject({ kind: 'chamfer', face: 'max', size: 0.25, depth: 0.5 });
    s().undo();
    expect(s().doc).toEqual(before);
    s().redo();
    expect(part('t').angleCuts).toEqual([]);
    expect(part('t').profiles).toHaveLength(1);
  });

  it('a row that does not convert (a vertical arris) writes nothing and returns null', () => {
    const b = createBoard({ id: 't', name: 'Top', length: 30, width: 12, thickness: 1 });
    setup(docOf([{ ...b, angleCuts: [chamfer(b, { face: 'length', from: 'max', along: 'width', alongFrom: 'max' })] }]));
    const before = s().doc;
    expect(s().stopChamfer('t', 'a1')).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
  });

  it('unknown part or row, and exploded (read-only): nothing written', () => {
    setup(docOf([top()]));
    const before = s().doc;
    expect(s().stopChamfer('nope', 'a1')).toBeNull();
    expect(s().stopChamfer('t', 'nope')).toBeNull();
    useStore.setState({ explode: 0.5 });
    expect(s().stopChamfer('t', 'a1')).toBeNull();
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
  });

  it('a Shape shared by a plain and a mirrored user: one Shape write, each user gets its own hand of the same wood', () => {
    const { id: _i, name: _n, position: _p, rotation: _r, ...shared } = top();
    const doc: SloydDocument = {
      ...createDocument('Shape'),
      shapes: [{ id: 's1', ...shared } as Shape],
      boards: [
        { id: 'a', name: 'Left', position: [0, 0, 0], rotation: 0, shape: 's1' },
        { id: 'b', name: 'Right', position: [40, 0, 0], rotation: 0, shape: 's1', mirrored: true },
      ],
    };
    setup(doc);
    const was = { a: part('a'), b: part('b') };
    expect(s().stopChamfer('b', 'a1')).toBeNull();        // from the MIRRORED user
    expect(s().past).toHaveLength(1);
    const shape = s().doc.shapes.find((x) => x.id === 's1')!;
    expect(shape.angleCuts).toEqual([]);
    expect(shape.profiles).toHaveLength(1);
    for (const id of ['a', 'b'] as const) {
      expect(part(id).angleCuts).toEqual([]);
      sameWood(was[id], was[id].angleCuts[0]!, part(id).profiles[0]!);
    }
  });

  it('a refusal addProfiles would give (a dovetailed front: the inside face at the pinned end) is returned and writes nothing', () => {
    const front: Board = { ...featuredCases()[0]!.joint, id: 'f', name: 'Front' };
    const cut = chamfer(front, { face: 'length', from: 'max', along: 'thickness', alongFrom: 'min' }, 0.125, 0.125);
    setup(docOf([{ ...front, angleCuts: [cut] }]));
    const p = stoppedChamferOf(part('f'), part('f').angleCuts[0]!);
    expect(p).not.toBeNull();
    const before = s().doc;
    const json = JSON.stringify(before);
    expect(s().stopChamfer('f', 'a1')).toBe(dovetailMoveClear('Front'));
    expect(s().doc).toBe(before);
    expect(JSON.stringify(s().doc)).toBe(json);
    expect(s().past).toHaveLength(0);
  });
});
