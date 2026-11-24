import { describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from './document';
import type { Board, Dovetail, HoleRow, SloydDocument } from './types';
import { worldParts } from './tree';
import { withDovetails } from './dovetailModel';
import { fingerLayout, fingerSets, notchCuts } from './boxJoints';
import { boxMoveClear } from './boxJointText';
import { dovetailMoveClear } from './dovetailText';

/**
 * Code review R11 (C, F2): a part with a dovetail at one end and a finger set at the other (reachable: finger notches cut by
 * hand, each clear of the dovetail zone while no set exists yet). The store's cut and hole zone refusals returned after the
 * DOVETAIL check, so a hole or a cut in the finger zone was admitted, though `mortiseZoneHit` and `addedJointHit` judge both
 * kinds (`jointZones`, the ONE extension point). Both kinds are judged now, dovetails first.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
const part = () => worldParts(s().doc).find((b) => b.id === 'h')!;
const tails: Dovetail = { id: 'd1', dim: 'length', end: 'max', role: 'tails', count: 2, slope: 8, pin: 0.25, depth: 0.5 };
const notches = notchCuts(fingerLayout(4, 0.5)!, false, 'max', 'length', 'min', 'width', 0.5, ['n1', 'n2', 'n3', 'n4']);
const mixed = (): Board => withDovetails(createBoard({ id: 'h', name: 'Half', posture: 'on-edge', length: 20, width: 4, thickness: 0.5, cuts: notches }), [tails]);
const row = (station: number, alongFrom: 'min' | 'max' = 'min'): Omit<HoleRow, 'id'> => ({
  face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom, station, count: 1, pitch: 1, acrossFrom: 'min', inset: 2,
});
const rabbet = (from: 'min' | 'max') => ({ face: 'length' as const, from, across: 'width' as const, offset: 0, width: 2, depth: 0.2, stopMin: 0, stopMax: 0 });

describe('a dovetailed part with a finger set: both zones are judged (R11 F2)', () => {
  it('the fixture: one dovetail and one recognised finger set', () => {
    setup({ ...createDocument('D'), boards: [mixed()] });
    expect(part().dovetails).toHaveLength(1);
    expect(fingerSets(part())).toHaveLength(1);
  });
  it('a hole in the finger zone refuses with the box-joint sentence', () => {
    setup({ ...createDocument('D'), boards: [mixed()] });
    expect(s().addHoleRows('h', [row(0.25)])).toBe(boxMoveClear('Half'));
    expect(part().holes).toHaveLength(0);
  });
  it('a cut in the finger zone refuses with the box-joint sentence', () => {
    setup({ ...createDocument('D'), boards: [mixed()] });
    expect(s().addCut('h')).toBeNull();
    expect(s().updateCut('h', part().cuts.at(-1)!.id, rabbet('min'))).toBe(boxMoveClear('Half'));
  });
  it('controls: the dovetail zone still refuses first with its own sentence; clear of both, admitted', () => {
    setup({ ...createDocument('D'), boards: [mixed()] });
    expect(s().addHoleRows('h', [row(0.25, 'max')])).toBe(dovetailMoveClear('Half'));
    expect(s().addCut('h')).toBeNull();
    expect(s().updateCut('h', part().cuts.at(-1)!.id, rabbet('max'))).toBe(dovetailMoveClear('Half'));
    expect(s().addHoleRows('h', [row(10)])).toBeNull();
  });
});
