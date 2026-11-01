import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { AngleCut, BandType, Board, Cut, CutFrom, Dimension, Dovetail, ProfileCut, ProfileSide } from './types';
import { CLEAR_WORDS, effectiveZone, notClear, type JointZone } from './jointClear';
import { chamferCut, defaultChamfer, miterCut } from './angleCuts';
import { dovetailJointZones, dovetailZones } from './dovetails';
import { fingerJointZones, fingerSets } from './boxJoints';
import { withDovetails } from './dovetailModel';
import { BUILT_IN_BAND } from './bandModel';
import { profileView } from './profiles';
import { profilePath } from './profilePath';
import { builtSwept } from './sweep';
import { endToEnd, loop, stopped, topCorners, twoSide } from './sweepFixtures';
import { ARCH } from './curveFixtures';
import { effectiveZones, featuredCases } from './featuredJointFixtures';

/** Joints on featured parts, Task 2: the ONE clear-of-the-joint predicate (`notClear`) and the zone providers. */

const side = (across: 'length' | 'width', from: CutFrom): ProfileSide => ({ across, from });
const apron = (extra: Partial<Board> = {}): Board => createBoard({ length: 30, width: 5, thickness: 0.75, ...extra });
const front = (extra: Partial<Board> = {}): Board => createBoard({ length: 20, width: 5, thickness: 0.75, ...extra });
/** A zone `run` deep at one end of `dim`, whole on the other two; `slab` as given. */
function zone(b: Board, dim: Dimension, end: CutFrom, run: number, slab: [number, number] | null = null): JointZone {
  const region = { length: [0, b.length], width: [0, b.width], thickness: [0, b.thickness] } as JointZone['region'];
  region[dim] = end === 'min' ? [0, run] : [b[dim] - run, b[dim]];
  return { region, slab, dim, end };
}
/** A tails zone at the length end (depth 3/4); a pins zone 1/2 deep at length max, its show face max lapped `lap`. */
const tailsAt = (b: Board, end: CutFrom) => zone(b, 'length', end, 0.75);
const pinsAt = (b: Board, lap: number | null) => zone(b, 'length', 'max', 0.5, lap === null ? null : [b.thickness - lap, b.thickness]);
const SOLID: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const cove = (p: ProfileCut, size: number): ProfileCut => ({ ...p, kind: 'cove', size });

describe('notClear: each kind against a zone', () => {
  it('a chamfer along the top edge meets a tails zone', () => {
    const b = apron({ angleCuts: [{ id: 'a1', ...defaultChamfer(apron()) }] });
    const z = tailsAt(b, 'max');
    expect(notClear(b, [z], [])).toEqual([{ kind: 'angle cut', id: 'a1', zone: z }]);
  });
  it('an end miter at the far end is clear', () => {
    const b = apron({ angleCuts: [{ id: 'a1', ...miterCut({ end: 'min', across: 'width', longSide: 'max', ratio: 1 }, apron()) }] });
    expect(notClear(b, [tailsAt(b, 'max')], [])).toEqual([]);
    // the control: the same miter meets a zone at its own end
    expect(notClear(b, [tailsAt(b, 'min')], []).map((n) => n.id)).toEqual(['a1']);
  });
  it('a centred arch is clear of both ends', () => {
    const b = apron({ curves: [ARCH] });
    expect(notClear(b, [tailsAt(b, 'min'), tailsAt(b, 'max')], [])).toEqual([]);
    // the control: a zone 3.5" deep reaches the arch (which starts 3" in)
    const z = zone(b, 'length', 'max', 3.5);
    expect(notClear(b, [z], [])).toEqual([{ kind: 'curve', id: 'c1', zone: z }]);
  });
  it('a band on the far end\'s edge is clear; a band on a long edge meets', () => {
    const end = apron({ bands: [{ side: side('length', 'min'), type: SOLID.id }] });
    expect(notClear(end, [tailsAt(end, 'max')], [SOLID])).toEqual([]);
    const long = apron({ bands: [{ side: side('width', 'min'), type: SOLID.id }] });
    const z = tailsAt(long, 'max');
    expect(notClear(long, [z], [SOLID])).toEqual([{ kind: 'edge banding', id: 'band:width:min', zone: z }]);
  });
  it('a zero-thickness tape band is never judged', () => {
    const b = apron({ bands: [{ side: side('width', 'min'), type: BUILT_IN_BAND.id }] });
    expect(BUILT_IN_BAND.thickness).toBe(0);
    expect(notClear(b, [tailsAt(b, 'max')], [BUILT_IN_BAND])).toEqual([]);
  });
});

describe('notClear: the show-face slab', () => {
  it('a show-face loop at depth 0.25 is clear of a half-blind pins zone with lap 0.3', () => {
    const b = front({ profiles: [loop('p1', 0.25)] });
    expect(builtSwept(profileView(b)).map((p) => p.id)).toEqual(['p1']);   // premise: swept, built
    expect(notClear(b, [pinsAt(b, 0.3)], [])).toEqual([]);
  });
  it('the same loop on a THROUGH pins zone meets (no slab)', () => {
    const b = front({ profiles: [loop('p1', 0.25)] });
    const z = pinsAt(b, null);
    expect(notClear(b, [z], [])).toEqual([{ kind: 'edge profile', id: 'p1', zone: z }]);
  });
  it('the slab is on the outside face: the loop on the INSIDE face meets', () => {
    const b = front({ profiles: [loop('p1', 0.25, 'roundover', 'min')] });
    expect(notClear(b, [pinsAt(b, 0.3)], []).map((n) => n.id)).toEqual(['p1']);
    // and a slab on face min clears it
    expect(notClear(b, [zone(b, 'length', 'max', 0.5, [0, 0.3])], [])).toEqual([]);
  });
  it('a swept loop exactly lap deep meets (closed)', () => {
    const b = front({ profiles: [loop('p1', 0.3)] });
    expect(builtSwept(profileView(b)).map((p) => p.id)).toEqual(['p1']);
    expect(notClear(b, [pinsAt(b, 0.3)], []).map((n) => [n.kind, n.id])).toEqual([['edge profile', 'p1']]);
  });
  it('a straight stopped profile exactly lap deep is clear (open)', () => {
    const b = front({ profiles: [cove(stopped('p1', side('width', 'min'), 1, 19.8), 0.3)] });
    const view = profileView(b);
    expect(view.profiles).toEqual([]);                                     // premise: a view curve, not swept
    expect(view.curves.map((c) => c.id)).toEqual(['p1']);
    expect(notClear(b, [pinsAt(b, 0.3)], [])).toEqual([]);
  });
  it('1e-6 deeper, both meet', () => {
    const sw = front({ profiles: [loop('p1', 0.3 + 1e-6)] });
    expect(notClear(sw, [pinsAt(sw, 0.3)], []).map((n) => n.id)).toEqual(['p1']);
    const st = front({ profiles: [cove(stopped('p1', side('width', 'min'), 1, 19.8), 0.3 + 1e-6)] });
    expect(profileView(st).profiles).toEqual([]);
    expect(notClear(st, [pinsAt(st, 0.3)], []).map((n) => [n.kind, n.id])).toEqual([['edge profile', 'p1']]);
  });
  it('an angle cut on the show face: exactly lap deep is clear (open), 1e-6 deeper meets', () => {
    // the width-min / thickness-max edge: 0.2 into the width, `leg` into the thickness from the show face
    const at = (leg: number): Board => front({ angleCuts: [{ id: 'a1',
      ...chamferCut({ face: 'width', from: 'min', along: 'thickness', alongFrom: 'max', legFace: 0.2, legAlong: leg }, front()) } as AngleCut] });
    expect(notClear(at(0.3), [pinsAt(front(), 0.3)], [])).toEqual([]);
    expect(notClear(at(0.3 + 1e-6), [pinsAt(front(), 0.3)], []).map((n) => [n.kind, n.id])).toEqual([['angle cut', 'a1']]);
    // and on a through zone it meets at any depth
    expect(notClear(at(0.3), [pinsAt(front(), null)], []).map((n) => n.id)).toEqual(['a1']);
  });
  it('a band under the slab only: a slab the whole thickness leaves no zone', () => {
    const b = apron({ bands: [{ side: side('width', 'min'), type: SOLID.id }] });
    const whole = zone(b, 'length', 'max', 0.75, [0, b.thickness]);
    expect(effectiveZone(whole, b.thickness)).toBeNull();
    expect(notClear(b, [whole], [SOLID])).toEqual([]);
  });
});

describe('effectiveZone', () => {
  const b = front();
  it('removes the slab from the thickness on either face', () => {
    expect(effectiveZone(pinsAt(b, 0.3), 0.75)).toEqual({ length: [19.5, 20], width: [0, 5], thickness: [0, 0.45] });
    expect(effectiveZone(zone(b, 'length', 'max', 0.5, [0, 0.3]), 0.75)).toEqual({ length: [19.5, 20], width: [0, 5], thickness: [0.3, 0.75] });
  });
  it('no slab: the zone itself', () => {
    expect(effectiveZone(pinsAt(b, null), 0.75)).toEqual({ length: [19.5, 20], width: [0, 5], thickness: [0, 0.75] });
  });
});

describe('notClear: a FAULTED swept profile is judged (Review Focus 3)', () => {
  it('a too-tight loop (judged by its waste) in the zone meets', () => {
    const b = topCorners(0.25, loop('w', 0.375));
    const view = profileView(b);
    expect(view.profiles.map((p) => p.id)).toEqual(['w']);                // premise: stored swept…
    expect(builtSwept(view)).toEqual([]);                                  // …and faulted: it builds nothing
    expect(profilePath(view, view.profiles[0]!)).not.toBeNull();           // the waste branch judges it
    const z = tailsAt(b, 'max');
    // (the corner curves meet it too, ahead of it)
    expect(notClear(b, [z], []).filter((n) => n.kind === 'edge profile')).toEqual([{ kind: 'edge profile', id: 'w', zone: z }]);
  });
  it('a crossed run (no path: sweptWasteMeetsBox cannot judge it) counts as meeting', () => {
    const b = topCorners(2, twoSide('p1', side('length', 'max'), 0.5, side('width', 'min'), 35.5));
    const view = profileView(b);
    expect(view.profiles.map((p) => p.id)).toEqual(['p1']);
    expect(builtSwept(view)).toEqual([]);
    expect(profilePath(view, view.profiles[0]!)).toBeNull();               // premise: the null-path branch
    const z = tailsAt(b, 'min');
    expect(notClear(b, [z], []).filter((n) => n.kind === 'edge profile')).toEqual([{ kind: 'edge profile', id: 'p1', zone: z }]);
  });
});

describe('notClear: order', () => {
  it('angle cuts, curves, profiles (view curve then swept, whatever the stored order), bands', () => {
    const b = apron({
      angleCuts: [{ id: 'a1', ...defaultChamfer(apron()) }],
      curves: [ARCH],
      profiles: [endToEnd('w1', side('width', 'min')), endToEnd('s1', side('width', 'max'))],   // round the arch: swept; the top: straight
      bands: [{ side: side('width', 'max'), type: SOLID.id }],
    });
    const view = profileView(b);
    expect(view.profiles.map((p) => p.id)).toEqual(['w1']);
    expect(view.curves.map((c) => c.id)).toEqual(['c1', 's1']);
    const z = zone(b, 'length', 'max', 15);
    expect(notClear(b, [z], [SOLID]).map((n) => [n.kind, n.id])).toEqual([
      ['angle cut', 'a1'], ['curve', 'c1'], ['edge profile', 's1'], ['edge profile', 'w1'], ['edge banding', 'band:width:max'],
    ]);
  });
  it('each feature once, with the FIRST zone it meets (in the zones\' order)', () => {
    const b = apron({ bands: [{ side: side('width', 'min'), type: SOLID.id }] });
    const [zMax, zMin] = [tailsAt(b, 'max'), tailsAt(b, 'min')];
    expect(notClear(b, [zMax, zMin], [SOLID])).toEqual([{ kind: 'edge banding', id: 'band:width:min', zone: zMax }]);
    expect(notClear(b, [zMin, zMax], [SOLID])).toEqual([{ kind: 'edge banding', id: 'band:width:min', zone: zMin }]);
  });
});

it('CLEAR_WORDS', () => {
  expect(CLEAR_WORDS).toEqual({ 'angle cut': 'an angle cut', curve: 'a curve', 'edge profile': 'an edge profile', 'edge banding': 'edge banding' });
});

describe('dovetailJointZones', () => {
  it('a lipped part with lipEdges: J strips carry the slab and the entry\'s dim/end', () => {
    const d: Dovetail = { id: 'd1', dim: 'length', end: 'max', role: 'pins', count: 3, slope: 8, pin: 0.25, depth: 0.5, outside: 'max', lap: 0.25, lip: 0.375, lipEdges: 'max' };
    const b = withDovetails(front({ posture: 'on-edge' }), [d]);
    const zs = dovetailJointZones(b);
    expect(zs.map((z) => z.region)).toEqual(dovetailZones(b));
    expect(zs).toHaveLength(2);                                            // the entry, then its one J strip (width max)
    expect(zs.map((z) => [z.dim, z.end, z.slab])).toEqual([['length', 'max', [0.5, 0.75]], ['length', 'max', [0.5, 0.75]]]);
    expect(zs[1]!.region.width).toEqual([5 - 0.375, 5]);
  });
  it('outside min: the slab is [0, lap]; tails and through pins have none', () => {
    const pins: Dovetail = { id: 'd1', dim: 'length', end: 'min', role: 'pins', count: 3, slope: 8, pin: 0.25, depth: 0.5, outside: 'min', lap: 0.3 };
    const tails: Dovetail = { id: 'd2', dim: 'width', end: 'max', role: 'tails', count: 3, slope: 8, pin: 0.25, depth: 0.75, lap: 0.3 };
    const through: Dovetail = { id: 'd3', dim: 'length', end: 'max', role: 'pins', count: 3, slope: 8, pin: 0.25, depth: 0.5, outside: 'max' };
    const b = withDovetails(front(), [pins, tails, through]);
    expect(dovetailJointZones(b).map((z) => [z.dim, z.end, z.slab])).toEqual([['length', 'min', [0, 0.3]], ['length', 'max', null], ['width', 'max', null]]);
  });
});

describe('fingerJointZones', () => {
  const cut = (id: string, offset: number, width: number): Cut => ({ id, face: 'length', from: 'min', across: 'thickness', offset, width, depth: 0.5, stopMin: 0, stopMax: 0 });
  it('an uneven set spans whole J, no slab', () => {
    const b = createBoard({ length: 20, width: 2.625, thickness: 0.5, cuts: [cut('a', 0, 0.25), cut('b', 0.75, 0.5), cut('c', 1.75, 0.5)] });
    expect(fingerSets(b).map((s) => s.span)).toEqual([[0, 2.25]]);        // premise: pass 2 read it with a span
    expect(fingerJointZones(b)).toEqual([{ region: { length: [0, 0.5], width: [0, 2.625], thickness: [0, 0.5] }, slab: null, dim: 'length', end: 'min' }]);
  });
});

describe('every admitted pairing (Task 1\'s featuredCases) is clear of its own zones', () => {
  for (const c of featuredCases()) {
    it(c.name, () => {
      const zones = [...dovetailJointZones(c.both), ...fingerJointZones(c.both)];
      expect(zones.length).toBeGreaterThan(0);
      expect(notClear(c.both, zones, [])).toEqual([]);
      // the same effective zones as Task 1's test-local helper
      expect(zones.map((z) => effectiveZone(z, c.both.thickness))).toEqual(effectiveZones(c.both));
    });
  }
});
