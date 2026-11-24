import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from './document';
import type { Board, Dovetail, SloydDocument } from './types';
import { worldParts } from './tree';
import { withDovetails } from './dovetailModel';
import { dovetailFaults, dovetailJointZones } from './dovetails';
import { notClear } from './jointClear';
import { chamferCut } from './angleCuts';
import { dovetailMoveClear } from './dovetailText';

/**
 * Code review R11 (C, F1): a pins entry whose `lap` FAULTS (not strictly inside the part's thickness: a thickness edit below
 * it is kept, inv 62) still keeps its zone ("a faulted one too: it builds again once fixed"), but its show-face slab covered
 * the whole thickness, so `effectiveZone` was null and every feature read clear of that end: an angle cut into the joint was
 * admitted, and became an overlap once the thickness came back. A faulted lap has NO slab: the whole zone, conservatively.
 */
const pins = (lap: number): Dovetail => ({ id: 'd1', dim: 'length', end: 'max', role: 'pins', count: 3, slope: 8, pin: 0.25, depth: 0.5, outside: 'max', lap });
const front = (t: number, lap: number, extra: Partial<Board> = {}): Board =>
  withDovetails(createBoard({ id: 'f', name: 'Front', posture: 'on-edge', length: 20, width: 5, thickness: t, ...extra }), [pins(lap)]);
/** A chamfer on the INSIDE face's (thickness min) width-max edge: into the pins zone, off a sound lap's slab. */
const inner = chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'min', legFace: 0.05, legAlong: 0.05 }, { length: 20, width: 5, thickness: 0.75 });
const ids = (b: Board) => notClear(b, dovetailJointZones(b), []).map((n) => n.id);

describe('a faulted lap keeps its whole zone (R11 F1)', () => {
  it('control: a sound lap: the inside chamfer is not clear', () => {
    expect(ids(front(0.75, 0.3, { angleCuts: [{ id: 'a1', ...inner }] }))).toEqual(['a1']);
  });
  it('the lap at or past the thickness (faulted): the chamfer is still not clear', () => {
    for (const lap of [0.25, 0.3, 1]) {
      const b = front(0.25, lap, { angleCuts: [{ id: 'a1', ...inner }] });
      expect(dovetailFaults(b, b.dovetails![0]!)).toContain('lap');
      expect(ids(b), `lap ${lap}`).toEqual(['a1']);
    }
  });
  it('a sound lap keeps its slab: a chamfer wholly inside the show-face slab stays clear', () => {
    const outer = chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.05, legAlong: 0.05 }, { length: 20, width: 5, thickness: 0.75 });
    expect(ids(front(0.75, 0.3, { angleCuts: [{ id: 'a1', ...outer }] }))).toEqual([]);
  });

  const s = () => useStore.getState();
  const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
  it('through the store: after a resize below the lap, the chamfer into the joint still refuses', () => {
    setup({ ...createDocument('T'), boards: [front(0.75, 0.3)] });
    expect(s().updateBoard('f', { thickness: 0.25 })).toBeUndefined();
    const b = worldParts(s().doc).find((x) => x.id === 'f')!;
    expect(dovetailFaults(b, b.dovetails![0]!)).toContain('lap');
    expect(s().addAngleCuts('f', [inner])).toBe(dovetailMoveClear('Front'));
  });
});
