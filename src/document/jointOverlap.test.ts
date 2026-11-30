import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from './document';
import type { BandType, Board, Dovetail, Mortise, Region, SloydDocument } from './types';
import { worldParts } from './tree';
import { jointOverlapNotes, mortiseZoneHit } from './jointOverlap';
import { notClear } from './jointClear';
import { builtDovetails, dovetailJointZones } from './dovetails';
import { fingerJointZones, fingerSets } from './boxJoints';
import { withDovetails } from './dovetailModel';
import { defaultChamfer } from './angleCuts';
import { profileView } from './profiles';
import { profilePath } from './profilePath';
import { loop, stopped, topCorners, twoSide } from './sweepFixtures';
import { ARCH } from './curveFixtures';
import { expectKeptOverlap, featuredCases, type FeaturedCase } from './featuredJointFixtures';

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

describe('one count line per kind per end (copy review 2026-11-30, fu 659 (a)): never two identical lines', () => {
  it('two arches brought into the dovetails by one resize: `Two curves reach …`, one line', () => {
    setup([{ ...archSide(), curves: [ARCH, { ...ARCH, id: `${ARCH.id}-2` }] }]);
    expect(jointOverlapNotes(part('l'), [])).toEqual(NONE);
    s().updateBoard('l', { length: 27.5 });
    expect(part('l').curves).toHaveLength(2);
    expect(jointOverlapNotes(part('l'), [])).toEqual({ dovetails: ['Two curves reach the dovetails at the length max end.'], box: [] });
  });
  it('edge banding on both long edges at a jointed end: `Edge banding on two edges reaches …`, one line', () => {
    const b: Board = { ...archSide(), curves: [], bands: [
      { side: { across: 'width', from: 'max' }, type: SOLID.id }, { side: { across: 'width', from: 'min' }, type: SOLID.id },
    ] };
    expect(jointOverlapNotes(b, [SOLID]).dovetails).toEqual(['Edge banding on two edges reaches the dovetails at the length max end.']);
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

/** The four parts of a kept overlap, stripped from the stored `both` (nothing re-planned): `joint` without its features,
 *  `feature` without its dovetails, `plain` without either. */
function stripped(name: string, both: Board): FeaturedCase {
  const joint: Board = { ...both, curves: [], profiles: [], angleCuts: [] };
  const { dovetails: _a, ...feature } = both;
  const { dovetails: _b, ...plain } = joint;
  void _a; void _b;
  return { name, plain, joint, feature, both };
}
const box = (length: [number, number], width: [number, number], thickness: [number, number]): Region => ({ length, width, thickness });

describe('the readers on a kept overlap (spec §4.2 STOP rule; expectKeptOverlap)', () => {
  it('A: the resized arch side (a sliver of the arch, about 0.063" high, in the tails\' half-pin socket)', () => {
    s().updateBoard('l', { length: 27.5 });
    expectKeptOverlap(stripped('A', part('l')), box([26.75, 27], [0, 0.07], [0, 0.75]));
  });

  it('B: the stretched side (a straight stopped profile, a view curve: its run-out in the zone)', () => {
    setup([withDovetails(createBoard({ id: 'm', name: 'Side', length: 20, width: 5, thickness: 0.75,
      profiles: [stopped('p1', { across: 'width', from: 'max' }, 2, 18.5)] }), [tails('d1', 'max')])], ['m']);
    s().stretchItems(0, 19.4, 18.55);
    const c = stripped('B', part('m'));
    expect(profileView(c.both).profiles).toEqual([]);                                  // not swept: judged as a view curve
    expectKeptOverlap(c, box([18.65, 19.4], [4.5, 5], [0, 0.75]));
  });

  // C and D are reachable only from an EDITED FILE: lap and a profile's depth are absolute, so no Properties edit (thickness
  // included) makes a show-face profile reach past the slab, and a profile edit that would is refused (only-ADDED).
  it('C: a lipped front whose show-face thumbnail is deeper (0.3) than its lap (0.25) — hand-built', () => {
    const c = stripped('C', { ...featuredCases()[1]!.both, profiles: [{ ...loop('p1', 0.375, 'thumbnail'), depth: 0.3 }] });
    expectKeptOverlap(c, box([19.25, 20], [0, 5], [0.45, 0.5]));
  });

  it('D: a half-blind front with a 3/8" roundover loop, deeper than its lap (0.3) — hand-built', () => {
    const c = stripped('D', { ...featuredCases()[0]!.both, profiles: [loop('p1', 0.375)] });
    expectKeptOverlap(c, box([19.5, 20], [0, 5], [0.375, 0.45]));
  });
});

/** Box-joint twin of `stripped`: a finger set is ordinary cuts (inv 61), so `joint` is `both` without its curves (the finger
 *  cuts kept), `feature` is `both` without its cuts (the arch kept), `plain` neither. */
function strippedBox(name: string, both: Board): FeaturedCase {
  const joint: Board = { ...both, curves: [] };
  const feature: Board = { ...both, cuts: [] };
  return { name, plain: { ...joint, cuts: [] }, joint, feature, both };
}

describe('the readers on the box-joint kept overlap (spec §4.2 STOP rule; final review item 3)', () => {
  it('E: case 6 shortened to 27 1/2" (the arch\'s sliver in the notch at width [0, 1])', () => {
    setup([{ ...featuredCases()[5]!.both, id: 'a', name: 'Apron' }]);
    s().updateBoard('a', { length: 27.5 });
    const c = strippedBox('E', part('a'));
    expect(fingerSets(c.both)).toHaveLength(1);                                       // premise: the fingers still read
    expect(c.both.cuts.some((k) => k.offset === 0 && k.width === 1)).toBe(true);      // the notch under the arch's sliver
    expectKeptOverlap(c, box([26.75, 27], [0, 0.07], [0, 0.75]));
  });
});


describe('fu 506: a resize brings a hole row or a cut into a joint zone — KEPT and noted', () => {
  // The 30" side (tails 3/4" at length max): a 1/4" hole at station 28.3 (to 28.425) and a 3/4" dado at offset 28 (to 28.75)
  // are clear of the zone [29.25, 30]; shortened to 29", the zone is [28.25, 29] and both reach it.
  const hole = { id: 'h1', face: 'thickness' as const, from: 'max' as const, diameter: 0.25, depth: 0.25, along: 'length' as const, alongFrom: 'min' as const, station: 28.3, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 2 };
  const dado = { id: 'c1', face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 28, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };
  const side = (extra: Partial<Board>) => withDovetails(createBoard({ id: 'l', name: 'Side', length: 30, width: 5, thickness: 0.75, ...extra }), [tails('d1', 'max')]);

  it('a hole row: clear before, stored unchanged after the resize, one line at the length max end', () => {
    setup([side({ holes: [hole] })]);
    expect(jointOverlapNotes(part('l'), [])).toEqual(NONE);                         // premise: clear before
    expect(s().updateBoard('l', { length: 29 })).toBeUndefined();
    expect(part('l').holes).toEqual([hole]);
    expect(jointOverlapNotes(part('l'), [])).toEqual({ dovetails: ['A hole reaches the dovetails at the length max end.'], box: [] });
  });

  it('a dado: clear before, stored unchanged after, one line; a groove running straight through the end is exempt', () => {
    setup([side({ cuts: [dado] })]);
    expect(jointOverlapNotes(part('l'), [])).toEqual(NONE);
    s().updateBoard('l', { length: 29 });
    expect(part('l').cuts).toEqual([dado]);
    expect(jointOverlapNotes(part('l'), [])).toEqual({ dovetails: ['A cut reaches the dovetails at the length max end.'], box: [] });
    // A drawer-bottom groove along the length, through both ends: runs through the zone, never noted (as at add time).
    const groove = { id: 'g1', face: 'thickness' as const, from: 'min' as const, across: 'length' as const, offset: 0.5, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
    expect(jointOverlapNotes(side({ cuts: [groove] }), [])).toEqual(NONE);
  });

  it('the box-joint twin: a hole brought into the fingers is noted; the finger set\'s own cuts never are', () => {
    const apron = featuredCases()[5]!.both;
    const zone = fingerSets(apron)[0]!;
    expect(jointOverlapNotes(apron, [])).toEqual(NONE);                             // its own notches: no line
    const L = apron.length;
    const h = { ...hole, station: L - zone.depth - 0.5, inset: apron.width / 2, face: 'thickness' as const };
    setup([{ ...apron, id: 'a', name: 'Apron', holes: [h] }]);
    expect(jointOverlapNotes(part('a'), [])).toEqual(NONE);
    s().updateBoard('a', { length: L - 0.5 });
    expect(fingerSets(part('a'))).toHaveLength(1);
    expect(jointOverlapNotes(part('a'), []).box).toContain('A hole reaches the box joints at the length max end.');
  });
});

describe('a mortise reaching a dovetail or finger zone, as a hole (apron tenons spec §6)', () => {
  /** A 30" side dovetailed at its max end (zone length 29.25 to 30); a mortise into its broad face at `station`. */
  const side = () => withDovetails(createBoard({ id: 'l', name: 'Side', length: 30, width: 5, thickness: 0.75 }), [tails('d1', 'max')]);
  const mortise = (station: number): Mortise => ({ id: 'm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station, acrossFrom: 'min', inset: 2.5, long: 1, short: 0.25, depth: 0.25 });

  it('mortiseZoneHit: one in the zone is a dovetail hit; one clear of it, or none, is null', () => {
    expect(dovetailJointZones(side())[0]!.region.length).toEqual([29.25, 30]);
    expect(mortiseZoneHit(side(), [mortise(29.5)])).toBe('dovetail');
    expect(mortiseZoneHit(side(), [mortise(20)])).toBeNull();
    expect(mortiseZoneHit(side(), [])).toBeNull();
    expect(mortiseZoneHit(createBoard({ name: 'Plain' }), [mortise(1)])).toBeNull();
  });

  it('closed, as a hole: a mortise whose face lies exactly on the zone\'s face touches it; 0.01 short does not', () => {
    // long 1 along the length: station 28.75 spans 28.25–29.25, its top face ON the zone's 29.25.
    expect(mortiseZoneHit(side(), [{ ...mortise(28.75) }])).toBe('dovetail');
    expect(mortiseZoneHit(side(), [{ ...mortise(28.74) }])).toBeNull();
  });

  it('a box-jointed part: the `box` branch', () => {
    const fingered = featuredCases()[5]!.both;
    expect(fingerSets(fingered)).toHaveLength(1);
    const z = fingerJointZones(fingered)[0]!.region;
    const m: Mortise = { id: 'm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: (z.length[0] + z.length[1]) / 2,
      acrossFrom: 'min', inset: fingered.width / 2, long: 0.25, short: 0.125, depth: 0.125 };
    expect(mortiseZoneHit(fingered, [m])).toBe('box');
    expect(jointOverlapNotes({ ...fingered, mortises: [m] }, []).box).toEqual([`A mortise reaches the box joints at the length ${fingerSets(fingered)[0]!.end} end.`]);
  });

  it('a kept mortise in the zone (a later edit) is noted, `A mortise …`; one clear of it is not', () => {
    expect(jointOverlapNotes({ ...side(), mortises: [mortise(29.5)] }, []).dovetails).toEqual(['A mortise reaches the dovetails at the length max end.']);
    expect(jointOverlapNotes({ ...side(), mortises: [mortise(20)] }, [])).toEqual(NONE);
  });
});
