import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from './document';
import type { BandType, Board, Dovetail, SloydDocument } from './types';
import { worldParts } from './tree';
import { jointOverlapNotes } from './jointOverlap';
import { notClear } from './jointClear';
import { builtDovetails, dovetailJointZones } from './dovetails';
import { fingerSets } from './boxJoints';
import { withDovetails } from './dovetailModel';
import { defaultChamfer } from './angleCuts';
import { profileView } from './profiles';
import { profilePath } from './profilePath';
import { loop, stopped, topCorners, twoSide } from './sweepFixtures';
import { ARCH } from './curveFixtures';
import { featuredCases } from './featuredJointFixtures';

/**
 * Joints on featured parts, Task 6 (spec §4.2): a feature a LATER edit (a Properties resize, a stretch) brings into a joint's
 * zone is KEPT (stored unchanged; no refusal) and noted, one line per feature per jointed end (`jointOverlapNotes`, over the
 * ONE predicate `notClear`, judged zone by zone).
 */
const s = () => useStore.getState();
const setup = (boards: Board[], selected: string[] = []) => {
  const doc: SloydDocument = { ...createDocument('T'), boards };
  useStore.setState({ doc, selectedIds: selected, openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false, stretchGuide: null });
};
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const tails = (id: string, end: 'min' | 'max'): Dovetail => ({ id, dim: 'length', end, role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75 });
const SOLID: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const NONE = { dovetails: [], box: [] };

/** A 30" side, tails 3/4" deep at length max (zone [29.25, 30]), and ARCH (length 3 to 27, measured from min): clear. */
const archSide = () => withDovetails(createBoard({ id: 'l', name: 'Side', length: 30, width: 5, thickness: 0.75, curves: [ARCH] }), [tails('d1', 'max')]);

beforeEach(() => setup([archSide()]));

describe('a Properties resize brings a clear arch into the dovetails: KEPT and noted', () => {
  it('shortened to 27 1/2" (zone [26.75, 27.5]), the arch is stored unchanged and noted at the length max end', () => {
    const before = part('l');
    expect(notClear(before, dovetailJointZones(before), [])).toEqual([]);           // premise: clear before
    expect(jointOverlapNotes(before, [])).toEqual(NONE);
    expect(s().updateBoard('l', { length: 27.5 })).toBeUndefined();                  // not refused
    expect(s().past).toHaveLength(1);
    const after = part('l');
    expect(after.length).toBe(27.5);
    expect(after.curves).toEqual(before.curves);                                     // KEPT, never clamped or dropped
    expect(builtDovetails(after)).toHaveLength(1);                                   // the joint still builds
    expect(jointOverlapNotes(after, [])).toEqual({ dovetails: ['A curve reaches the dovetails at the length max end.'], box: [] });
  });
});

describe('a stretch (inv 64) carries a profile into the dovetails: KEPT and noted', () => {
  it('a straight stopped roundover to 18 1/2", shrunk at 18.55 to 19.4" long: its run-out now reaches the zone', () => {
    setup([withDovetails(createBoard({ id: 'm', name: 'Side', length: 20, width: 5, thickness: 0.75,
      profiles: [stopped('p1', { across: 'width', from: 'max' }, 2, 18.5)] }), [tails('d1', 'max')])], ['m']);
    const before = part('m');
    expect(jointOverlapNotes(before, [])).toEqual(NONE);                              // premise: clear before
    expect(s().stretchItems(0, 19.4, 18.55)).toBeNull();
    expect(s().past).toHaveLength(1);
    const after = part('m');
    expect(after.length).toBeCloseTo(19.4, 12);
    expect(after.profiles).toEqual(before.profiles);                                 // its station is before the line: unchanged
    expect(jointOverlapNotes(after, [])).toEqual({ dovetails: ['An edge profile reaches the dovetails at the length max end.'], box: [] });
  });
});

describe('a clear part has no note', () => {
  it('a plain part, a clear dovetailed part, and a clear box-jointed part', () => {
    expect(jointOverlapNotes(createBoard({ length: 30, width: 5, thickness: 0.75, curves: [ARCH] }), [])).toEqual(NONE);
    expect(jointOverlapNotes(archSide(), [])).toEqual(NONE);
    const box = featuredCases()[5]!.both;
    expect(fingerSets(box)).toHaveLength(1);
    expect(jointOverlapNotes(box, [])).toEqual(NONE);
  });
});

describe('the box-joint twin: a resize brings the arch into the fingers', () => {
  it('case 6 shortened to 27 1/2": its finger set still reads, the arch is kept, the note names the box joints', () => {
    setup([{ ...featuredCases()[5]!.both, id: 'a', name: 'Apron' }]);
    const before = part('a');
    expect(s().updateBoard('a', { length: 27.5 })).toBeUndefined();
    const after = part('a');
    expect(fingerSets(after)).toHaveLength(1);
    expect(after.curves).toEqual(before.curves);
    expect(jointOverlapNotes(after, [])).toEqual({ dovetails: [], box: ['A curve reaches the box joints at the length max end.'] });
  });
});

describe('the words: each kind, capitalised', () => {
  it('an angle cut and edge banding along the jointed long edge', () => {
    const b: Board = { ...archSide(), curves: [], angleCuts: [{ id: 'a1', ...defaultChamfer(archSide()) }], bands: [{ side: { across: 'width', from: 'max' }, type: SOLID.id }] };
    expect(jointOverlapNotes(b, [SOLID]).dovetails).toEqual([
      'An angle cut reaches the dovetails at the length max end.',
      'Edge banding reaches the dovetails at the length max end.',
    ]);
  });
});

describe('judged zone by zone: a feature reaching two jointed ends gets a line at each', () => {
  it('a crossed swept run (no path: it counts as meeting every zone) on a top with tails at both ends', () => {
    const top = withDovetails(topCorners(2, twoSide('p1', { across: 'length', from: 'max' }, 0.5, { across: 'width', from: 'min' }, 35.5)), [tails('d0', 'min'), tails('d1', 'max')]);
    const view = profileView(top);
    expect(profilePath(view, view.profiles[0]!)).toBeNull();                         // premise: the null-path branch
    const notes = jointOverlapNotes(top, []).dovetails.filter((l) => l.startsWith('An edge profile'));
    expect(notes).toEqual([
      'An edge profile reaches the dovetails at the length min end.',
      'An edge profile reaches the dovetails at the length max end.',
    ]);
  });

  it('a lipped front: a profile meeting the end zone AND its J strip (both named length max) is one line', () => {
    const lipped: Board = { ...featuredCases()[1]!.both, profiles: [{ ...loop('p1', 0.375, 'thumbnail'), depth: 0.3 }] };
    const zones = dovetailJointZones(lipped);
    expect(zones.filter((z) => notClear(lipped, [z], []).length > 0).length).toBe(2);   // premise: two zones met
    expect(jointOverlapNotes(lipped, [])).toEqual({ dovetails: ['An edge profile reaches the dovetails at the length max end.'], box: [] });
  });
});
