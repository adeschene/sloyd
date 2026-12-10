import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import type { AngleCut, BandType, Board, CurveCut, Dovetail, ProfileCut, ShapedBoard, SloydDocument, StoredBoard } from '../document/types';
import { displayNames, worldParts } from '../document/tree';
import { dovetailsOf, withDovetails } from '../document/dovetailModel';
import { dovetailFeatureInTheWay, dovetailMoveClear, dovetailRemoveFirst } from '../document/dovetailText';
import { boxFeatureInTheWay, boxMoveClear } from '../document/boxJointText';
import { fingerJointZones, fingerSets } from '../document/boxJoints';
import { BUILT_IN_BAND } from '../document/bandModel';
import { archCurve } from '../document/curves';
import { chamferCut, miterCut } from '../document/angleCuts';
import { profileView } from '../document/profiles';
import { sharedOf } from '../document/links';
import { loop, stopped } from '../document/sweepFixtures';
import { featuredCases } from '../document/featuredJointFixtures';
import { builtSwept } from '../document/sweep';
import { notClear } from '../document/jointClear';
import { dovetailJointZones } from '../document/dovetails';
import { boxOverlapNotes, dovetailOverlapNotes } from '../document/jointOverlap';

/**
 * Joints on featured parts, Task 4 (spec §4.2): the store lets a DOVETAILED part take angle cuts, curves, edge profiles and
 * bands clear of its joint (`jointClearRefusal`, the ONE predicate `notClear`; an edit refuses only what it ADDS), in both
 * orders (feature then joint, joint then feature), also through a Shape-linked or mirrored user. A refusal is decided before
 * `edit()`: the document is the SAME object and no undo entry is pushed. The order tests (spec §4.4) cover through, half-blind
 * and LIPPED dovetails and BOX JOINTS (fu 663, final review item 1).
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const docOf = (boards: StoredBoard[], extra: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('T'), boards, ...extra });

function expectRefused(run: () => string | null, sentence: string) {
  const before = s().doc;
  const json = JSON.stringify(before);
  const n = s().past.length;
  expect(run()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(JSON.stringify(s().doc)).toBe(json);
  expect(s().past.length).toBe(n);
}
const succeeds = (run: () => string | null) => {
  const n = s().past.length;
  expect(run()).toBeNull();
  expect(s().past.length).toBe(n + 1);
};

const SOLID: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const tails = (id: string, end: 'min' | 'max', depth: number): Dovetail =>
  ({ id, dim: 'length', end, role: 'tails', count: 3, slope: 8, pin: 0.25, depth });
/** A drawer front as a one-part document: case 1's half-blind pins at length max (lap 0.3, outside max), no features. */
const halfBlind = (extra: Partial<Board> = {}): Board => ({ ...featuredCases()[0]!.joint, id: 'f', name: 'Front', ...extra });
/** A 20" side, tails 3/4 deep at length min only (zone length [0, 3/4]); the far end (length max) is free. */
const side = (extra: Partial<Board> = {}): Board =>
  withDovetails(createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', length: 20, width: 5, thickness: 0.75, ...extra }), [tails('d1', 'min', 0.75)]);

beforeEach(() => setup(docOf([halfBlind()])));

describe('a half-blind front: the show-face slab (spec §3.2)', () => {
  it('addProfiles of a show-face loop is stored; the same loop on the inside face refuses', () => {
    succeeds(() => s().addProfiles('f', [loop('x', 0.25, 'roundover', 'max')]));
    expect(part('f').profiles).toHaveLength(1);
    setup(docOf([halfBlind()]));
    expectRefused(() => s().addProfiles('f', [loop('x', 0.25, 'roundover', 'min')]), dovetailMoveClear('Front'));
  });

  // A straight stopped roundover on the top edge's INSIDE face (face min), clear of the zone [19.5, 20] until it runs on.
  const inner = (lo: number, hi: number, size = 0.1): ProfileCut => ({ ...stopped('p1', { across: 'width', from: 'max' }, lo, hi), face: 'min', size });

  it('updateProfile: moving a clear stopped profile into the zone refuses; one staying clear is taken', () => {
    setup(docOf([halfBlind({ profiles: [inner(2, 10)] })]));
    expect(profileView(part('f')).profiles).toHaveLength(0);   // a straight stopped profile (not swept), judged as a view curve
    const cur = part('f').profiles[0]!;
    const { id: _id, ...rest } = cur;
    void _id;
    expectRefused(() => s().updateProfile('f', 'p1', { ...rest, run: inner(2, 19.8).run }), dovetailMoveClear('Front'));
    succeeds(() => s().updateProfile('f', 'p1', { ...rest, run: inner(2, 12).run }));
  });

  it('updateProfile: a profile ALREADY in the zone (a kept overlap) can change its size only (only ADDED refuses)', () => {
    setup(docOf([halfBlind({ profiles: [inner(2, 19.8)] })]));
    const { id: _id, ...rest } = part('f').profiles[0]!;
    void _id;
    succeeds(() => s().updateProfile('f', 'p1', { ...rest, size: 0.12 }));
    expect(part('f').profiles[0]!.size).toBe(0.12);
  });
});

describe('a curve edit that flips a clear straight profile to swept', () => {
  it('refuses although the curve itself is clear: the profile (same id) becomes not-clear', () => {
    // A straight stopped roundover (2..15) on the width-min edge, clear of the zone [0, 3/4]; an arch on the OTHER edge
    // (side max) does not touch its edge, so it stays straight. Moving the arch (clear, start 8) onto the min edge makes the
    // profile follow the outline: swept, and `sweptWasteMeetsBox` judges it conservatively (closed) against the zone.
    const p: ProfileCut = { ...stopped('p1', { across: 'width', from: 'min' }, 2, 15), face: 'max' };
    const arch = (sideOf: 'min' | 'max') => archCurve({ through: 'thickness', along: 'length', side: sideOf, from: 'min', start: 8, span: 6, rise: 1 });
    setup(docOf([side({ profiles: [p], curves: [{ id: 'c1', ...arch('max') } as CurveCut] })]));
    expect(profileView(part('l')).profiles).toHaveLength(0);
    expectRefused(() => s().updateCurve('l', 'c1', arch('min')), dovetailMoveClear('Side left'));
    // The control: the same arch on the max edge again (a size change) is taken.
    expect(s().updateCurve('l', 'c1', { ...arch('max'), rise: 1.5 } as Omit<CurveCut, 'id'>)).toBeNull();
  });
});

describe('the only-ADDED rule is judged per ZONE (fix round 1)', () => {
  // A side dovetailed at BOTH ends (zones [0, 3/4] and [19 1/4, 20]); a stopped roundover on the inside face (no slab) kept
  // overlapping the min-end joint, as a resize would leave it.
  const both = (p: ProfileCut) => docOf([withDovetails(
    createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', length: 20, width: 5, thickness: 0.75, profiles: [p] }),
    [tails('d0', 'min', 0.75), tails('d1', 'max', 0.75)])]);
  const run = (lo: number, hi: number, size = 0.1): ProfileCut => ({ ...stopped('p1', { across: 'width', from: 'max' }, lo, hi), face: 'min', size });
  const edit = (p: ProfileCut) => { const { id: _id, ...rest } = p; void _id; return rest; };

  it('stretching a kept overlap at the min end so it also reaches the max end\'s joint refuses', () => {
    setup(both(run(0.2, 10)));
    expect(profileView(part('l')).profiles).toHaveLength(0);
    expectRefused(() => s().updateProfile('l', 'p1', edit(run(0.2, 19.8))), dovetailMoveClear('Side left'));
  });
  it('changing only its size, or going deeper into the SAME zone, is taken', () => {
    setup(both(run(0.2, 10)));
    succeeds(() => s().updateProfile('l', 'p1', edit(run(0.2, 10, 0.12))));
    succeeds(() => s().updateProfile('l', 'p1', edit(run(0.1, 10, 0.12))));
  });
});

describe('a dovetailed side takes bands and angle cuts clear of its joint', () => {
  beforeEach(() => setup(docOf([side()], { bandTypes: [BUILT_IN_BAND, SOLID] })));

  it('setBands: solid edging on the long edge (it runs through the zone) refuses; on the far end\'s edge is stored', () => {
    expectRefused(() => s().setBands(['l'], [{ across: 'width', from: 'max' }], SOLID.id), dovetailMoveClear('Side left'));
    succeeds(() => s().setBands(['l'], [{ across: 'length', from: 'max' }], SOLID.id));
    expect(part('l').bands).toHaveLength(1);
  });

  it('setBands: iron-on tape (0 thick) is never judged', () => {
    succeeds(() => s().setBands(['l'], [{ across: 'width', from: 'max' }], BUILT_IN_BAND.id));
  });

  it('setBands: a refusal on a LATER part refuses the whole call; the clear part is not written', () => {
    setup(docOf([createBoard({ id: 'p', name: 'Plain', length: 20, width: 5, thickness: 0.75, posture: 'on-edge' }), side()], { bandTypes: [BUILT_IN_BAND, SOLID] }));
    expectRefused(() => s().setBands(['p', 'l'], [{ across: 'width', from: 'max' }], SOLID.id), dovetailMoveClear('Side left'));
    expect(part('p').bands).toEqual([]);
  });

  it('addAngleCuts: a miter at the far end is stored; a top-edge chamfer along the joint refuses', () => {
    const far = miterCut({ end: 'max', across: 'width', longSide: 'max', ratio: 1 }, part('l'));
    succeeds(() => s().addAngleCuts('l', [far]));
    setup(docOf([side()]));
    const chamfer = chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.125, legAlong: 0.125 }, part('l'));
    expectRefused(() => s().addAngleCuts('l', [chamfer]), dovetailMoveClear('Side left'));
  });

  it('a lean and a round tenon are still "remove the dovetails first"', () => {
    expectRefused(() => s().setLean(['l'], { rake: 5 }), dovetailRemoveFirst('Side left'));
    expectRefused(() => s().addTenon('l', 'max', 0.25, 0.5), dovetailRemoveFirst('Side left'));
  });

  it('updateAngleCut and updateCurve return the refusal (string | null)', () => {
    const far = miterCut({ end: 'max', across: 'width', longSide: 'max', ratio: 1 }, part('l'));
    setup(docOf([side({ angleCuts: [{ id: 'a1', ...far } as AngleCut] })]));
    const moved = miterCut({ end: 'min', across: 'width', longSide: 'max', ratio: 1 }, part('l'));
    expectRefused(() => s().updateAngleCut('l', 'a1', moved), dovetailMoveClear('Side left'));
    expect(s().updateAngleCut('l', 'a1', miterCut({ end: 'max', across: 'width', longSide: 'max', ratio: 0.5 }, part('l')))).toBeNull();
    const arch = (start: number) => archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start, span: 6, rise: 1 });
    setup(docOf([side({ curves: [{ id: 'c1', ...arch(8) } as CurveCut] })]));
    expectRefused(() => s().updateCurve('l', 'c1', arch(0.2)), dovetailMoveClear('Side left'));
    expect(s().updateCurve('l', 'c1', arch(9))).toBeNull();
  });
});

// ---- Order independence (G3, Review Focus 5) -------------------------------------------------------------------------------

/** A drawer's corner (spec Task 3's drawer, two parts): the Front (on edge along X, 3/4" thick, 6" tall) meets Side left
 *  (1/2" thick) at the Front's length MIN end; its max end is free. `frontX` is where the Front starts (Side left is x ∈ [0, 1/2]). */
function corner(frontX: number, frontLength: number, extra: Partial<Board> = {}): SloydDocument {
  return docOf([
    createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: frontLength, width: 6, thickness: 0.75, position: [frontX, 0, 0], ...extra }),
    createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [0, 0, 0] }),
  ], { bandTypes: [BUILT_IN_BAND, SOLID] });
}
type Joint = () => string | null;
const through: Joint = () => s().dovetailCorners(['f', 'l'], 8, null, false, 'through');
const halfBlindJoint: Joint = () => s().dovetailCorners(['f', 'l'], 8, null, false, 'half-blind', null, null, 'ends');

/** A stored document normalised for comparison: every feature id replaced by its place, numbers rounded to 1e-9 (a rebase is
 *  not bit-exact against the same station typed in the moved frame). */
function normal(doc: SloydDocument): unknown {
  const round = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1e9) / 1e9 + 0
    : Array.isArray(v) ? v.map(round)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);
  const ided = (list: readonly { id: string }[] | undefined, tag: string) => list?.map((x, i) => ({ ...x, id: `${tag}${i}` }));
  return round({
    ...doc,
    boards: (doc.boards as Board[]).map((b) => ({
      ...b, dovetails: ided(b.dovetails, 'd'), curves: ided(b.curves, 'c'), profiles: ided(b.profiles, 'p'), angleCuts: ided(b.angleCuts, 'a'), cuts: ided(b.cuts, 'k'),
    })),
  });
}

/**
 * Runs the joint over a document that already holds the feature (feature then joint), and the feature added through the store
 * to the document the joint already changed (joint then feature). `add(g, front)` adds the feature with every min-based station
 * moved by `g`, the growth of the Front's length in the joint-first run (the planner's rebase, typed by hand: the feature is
 * authored in WORLD terms, so both orders author the same thing); `front` is the joint-first world Front, for a test whose
 * rebase is not `g` (a J move, a Front grown at both ends).
 */
function bothOrders(plain: SloydDocument, withFeature: SloydDocument, joint: Joint, add: (g: number, front: Board) => string | null) {
  setup(plain);
  expect(joint()).toBeNull();
  const g = part('f').length - (plain.boards[0] as Board).length;
  const jointOnly = s().doc;
  setup(withFeature);
  const a = joint();
  const featureFirst = s().doc;
  setup(jointOnly);
  const b = add(g, part('f'));
  return { a, b, featureFirst, jointFirst: s().doc, g };
}
const archAt = (start: number, span = 6): CurveCut => ({ id: 'x', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start, span, rise: 1 }) } as CurveCut);
const strip = <T extends { id: string }>(x: T): Omit<T, 'id'> => { const { id: _id, ...rest } = x; void _id; return rest; };
const FRONT_L = 30;

describe('order independence: feature then joint equals joint then feature (or both refuse naming the same part)', () => {
  it('case 1: a half-blind front with a show-face roundover loop', () => {
    const f = loop('p1', 3 / 16, 'roundover', 'max');
    const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { profiles: [f] }), halfBlindJoint, () => s().addProfiles('f', [strip(f)]));
    expect([r.a, r.b]).toEqual([null, null]);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
    expect(part('f').profiles).toHaveLength(1);
  });

  it('case 1 control: the same loop on the INSIDE face refuses both ways, naming Front', () => {
    const f = loop('p1', 3 / 16, 'roundover', 'min');
    const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { profiles: [f] }), halfBlindJoint, () => s().addProfiles('f', [strip(f)]));
    expect(r.a).toContain('Front');
    expect(r.b).toBe(dovetailMoveClear('Front'));
    expect(normal(r.jointFirst)).not.toEqual(normal(r.featureFirst));   // refused: the feature-first run kept its (joint-free) document
  });

  it('case 3: an arch and a stopped swept roundover (through dovetails)', () => {
    const c = archAt(3, 24);
    const p = stopped('p1', { across: 'width', from: 'min' }, 10, 20);
    const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { curves: [c], profiles: [p] }), through, (g) => {
      const shifted = stopped('p1', { across: 'width', from: 'min' }, 10 + g, 20 + g);
      return s().addCurves('f', [strip(archAt(3 + g, 24))]) ?? s().addProfiles('f', [strip(shifted)]);
    });
    expect([r.a, r.b]).toEqual([null, null]);
    expect(builtSweptCount(r.featureFirst)).toBe(1);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
  });

  it('case 4: a centred arch (through dovetails)', () => {
    const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { curves: [archAt(3, 24)] }), through, (g) => s().addCurves('f', [strip(archAt(3 + g, 24))]));
    expect([r.a, r.b]).toEqual([null, null]);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
  });

  it('case 5: an end miter at the free max end', () => {
    const miter = (b: Board) => miterCut({ end: 'max', across: 'width', longSide: 'max', ratio: 1 }, b);
    const plain = corner(0.5, FRONT_L);
    const r = bothOrders(plain, corner(0.5, FRONT_L, { angleCuts: [{ id: 'a1', ...miter(plain.boards[0] as Board) } as AngleCut] }), through,
      () => s().addAngleCuts('f', [miter(part('f'))]));
    expect([r.a, r.b]).toEqual([null, null]);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
  });

  // The Front starts 1/4 inside Side left, so its min end grows by g = 1/4 and the zone is the tails' depth z: an arch
  // whose rebased start is z ∓ 1e-6 lies 1e-6 inside or outside.
  describe('an arch near the moved end: its rebased start 1e-6 inside versus outside the zone', () => {
    const FRONT_X = 0.25;
    const plain = () => corner(FRONT_X, 12.25);
    const zoneOf = () => { setup(plain()); expect(through()).toBeNull(); return { g: part('f').length - 12.25, z: dovetailsOf(part('f'))[0]!.depth }; };
    it.each([['inside', -1e-6, false], ['outside', 1e-6, true]] as const)('%s: %s', (_n, delta, clear) => {
      const { g, z } = zoneOf();
      expect(g).toBeCloseTo(0.25, 12);
      expect(z).toBeGreaterThan(g + 0.01);                       // the unmoved start (z − g ∓ 1e-6) is a legal station
      const pre = z - g + delta;
      const r = bothOrders(plain(), corner(FRONT_X, 12.25, { curves: [archAt(pre, 3)] }), through, (gg) => s().addCurves('f', [strip(archAt(pre + gg, 3))]));
      if (clear) {
        expect([r.a, r.b]).toEqual([null, null]);
        expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
      } else {
        expect(r.a).toContain('Front');
        expect(r.b).toBe(dovetailMoveClear('Front'));
      }
    });
  });
});

const builtSweptCount = (doc: SloydDocument): number => builtSwept(profileView(worldParts(doc).find((b) => b.id === 'f')!)).length;

// ---- Order independence for a LIPPED front and for BOX JOINTS (spec §4.4, fu 663; final review item 1) -------------------

const lippedJoint: Joint = () => s().dovetailCorners(['f', 'l'], 8, null, false, 'lipped', null, null, 'ends-top');
/** A curve moved `dv` along its v (every point; the J move's rebase of a curve stored from the moved face, typed by hand). */
const shiftV = (c: Omit<CurveCut, 'id'>, du: number, dv: number): Omit<CurveCut, 'id'> => ({
  ...c, start: [c.start[0] + du, c.start[1] + dv], segments: c.segments.map((g) => ({ ...g, to: [g.to[0] + du, g.to[1] + dv] as [number, number] })),
});
/** A straight stopped COVE on the Front's TOP edge (width max), show face (max), `size` on both legs. A cove, not a roundover
 *  (JF-R6): a roundover 1e-6 past a face is ~1e-12 wide there, under the 1e-9 threshold; a cove is ~7e-4 wide. */
const topRun = (lo: number, hi: number, size: number): ProfileCut => ({ ...stopped('p1', { across: 'width', from: 'max' }, lo, hi), kind: 'cove', size });

describe('order independence: a LIPPED front (Ends and top: the J move, step 4b, raises its top face by the lip)', () => {
  it('premise: the joint-first Front grew its min end by depth + lip and its top by the lip; one J strip on top, slabbed', () => {
    setup(corner(0.5, FRONT_L));
    expect(lippedJoint()).toBeNull();
    const f = part('f');
    const d = dovetailsOf(f)[0]!;
    expect([d.role, d.outside, d.lap, d.lip, d.lipEdges]).toEqual(['pins', 'max', 0.25, 0.25, 'max']);
    expect([f.length, f.width]).toEqual([FRONT_L + 0.75, 6.25]);
    const strip = dovetailJointZones(f)[1]!;
    expect([strip.region.width, strip.slab]).toEqual([[6, 6.25], [0.5, 0.75]]);
  });

  it('(a) a 3/8 × 3/16 thumbnail loop on the show face: the same document both ways', () => {
    const f: ProfileCut = { ...loop('p1', 0.375, 'thumbnail', 'max'), depth: 3 / 16 };
    const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { profiles: [f] }), lippedJoint, () => s().addProfiles('f', [strip(f)]));
    expect([r.a, r.b]).toEqual([null, null]);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
    expect(part('f').profiles).toHaveLength(1);
  });

  it('(b) the same thumbnail on the INSIDE face refuses both ways, naming Front', () => {
    const f: ProfileCut = { ...loop('p1', 0.375, 'thumbnail', 'min'), depth: 3 / 16 };
    const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { profiles: [f] }), lippedJoint, () => s().addProfiles('f', [strip(f)]));
    expect(r.a).toBe(dovetailFeatureInTheWay('Front', 'edge profile'));
    expect(r.b).toBe(dovetailMoveClear('Front'));
  });

  it('(c) an arch on the TOP edge (stored from the moved face): the J move keeps its world place, the same document both ways', () => {
    // Feature first, `moveJ`'s rebase moves its v by the lip (it stays where it was in the world, its top on the strip's
    // inner face: touching, clear); joint first, the same world arch is typed on the grown Front (v + J growth, u + g).
    const arch = archCurve({ through: 'thickness', along: 'length', side: 'max', from: 'min', start: 10, span: 6, rise: 1 });
    const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { curves: [{ id: 'c1', ...arch } as CurveCut] }), lippedJoint,
      (g, front) => s().addCurves('f', [shiftV(arch, g, front.width - 6)]));
    expect([r.a, r.b]).toEqual([null, null]);
    expect(part('f').curves[0]!.start).toEqual([10.75, 0.25]);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
  });

  // The top-edge run follows its edge into the J strip [6, 6.25] (it is stored on the side, which the J move carries up); the
  // strip's slab is the lap, 1/4: a cove 1e-6 shallower is clear, 1e-6 deeper reaches the J rabbet behind the lip. (A CURVE
  // cannot be put 1e-6 inside the strip feature-first: the strip is the J move's NEW wood, and the rebase keeps a curve's
  // world place, so it can only touch the strip, as (c) does.)
  describe('(d) a top-edge cove 1e-6 inside versus outside the J strip\'s slab', () => {
    it.each([['inside', 1e-6, false], ['outside', -1e-6, true]] as const)('%s', (_n, delta, clear) => {
      const p = topRun(10, 20, 0.25 + delta);
      const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { profiles: [p] }), lippedJoint,
        (g) => s().addProfiles('f', [strip(topRun(10 + g, 20 + g, 0.25 + delta))]));
      if (clear) {
        expect([r.a, r.b]).toEqual([null, null]);
        expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
      } else {
        expect(r.a).toBe(dovetailFeatureInTheWay('Front', 'edge profile'));
        expect(r.b).toBe(dovetailMoveClear('Front'));
      }
    });
  });
});

const boxJoint: Joint = () => s().boxJointCorners(['f', 'l'], 0.75, false);
/** The corner with Side right too, at the Front's max end: the Front is box-jointed at both ends. */
const bothSides = (extra: Partial<Board> = {}): SloydDocument => {
  const d = corner(0.5, FRONT_L, extra);
  return { ...d, boards: [...d.boards, createBoard({ id: 'r', name: 'Side right', posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [0.5 + FRONT_L, 0, 0] })] };
};

describe('order independence: BOX JOINTS (the Front notched at its min end, Side left)', () => {
  it('(a) a centred arch clear of both finger zones (the Front jointed at both ends)', () => {
    const both: Joint = () => s().boxJointCorners(['f', 'l', 'r'], 0.75, false);
    const arch = archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1 });
    const r = bothOrders(bothSides(), bothSides({ curves: [{ id: 'c1', ...arch } as CurveCut] }), both,
      (_g, front) => s().addCurves('f', [shiftV(arch, 0.5 - front.position[0], 0)]));
    expect(fingerSets(part('f'))).toHaveLength(2);
    expect([r.a, r.b]).toEqual([null, null]);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
  });

  it.each(['edging', 'profile'] as const)('(a′) %s on the max END\'s edge of a Front jointed at BOTH ends refuses both ways (judged after that end\'s move)', (what) => {
    // Each follows its end: at the max end's move it lands in that end's finger zone. Feature first, the planner judges each
    // end on the part as moved so far (a fresh object per judgement: the views `notClear` reads are memoised per object).
    const both: Joint = () => s().boxJointCorners(['f', 'l', 'r'], 0.75, false);
    const end = { across: 'length' as const, from: 'max' as const };
    const run = stopped('p1', end, 1, 3);
    const r = what === 'edging'
      ? bothOrders(bothSides(), bothSides({ bands: [{ side: end, type: SOLID.id }] }), both, () => s().setBands(['f'], [end], SOLID.id))
      : bothOrders(bothSides(), bothSides({ profiles: [run] }), both, () => s().addProfiles('f', [strip(run)]));
    expect(r.a).toBe(boxFeatureInTheWay('Front', what === 'edging' ? 'edge banding' : 'edge profile'));
    expect(r.b).toBe(boxMoveClear('Front'));
  });

  it('(b) an end miter at the free max end', () => {
    const miter = (b: Board) => miterCut({ end: 'max', across: 'width', longSide: 'max', ratio: 1 }, b);
    const plain = corner(0.5, FRONT_L);
    const r = bothOrders(plain, corner(0.5, FRONT_L, { angleCuts: [{ id: 'a1', ...miter(plain.boards[0] as Board) } as AngleCut] }), boxJoint,
      () => s().addAngleCuts('f', [miter(part('f'))]));
    expect([r.a, r.b]).toEqual([null, null]);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
  });

  it('(c) solid edging on the free end\'s edge', () => {
    const end = { across: 'length' as const, from: 'max' as const };
    const r = bothOrders(corner(0.5, FRONT_L), corner(0.5, FRONT_L, { bands: [{ side: end, type: SOLID.id }] }), boxJoint,
      () => s().setBands(['f'], [end], SOLID.id));
    expect([r.a, r.b]).toEqual([null, null]);
    expect(part('f').bands).toHaveLength(1);
    expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
  });

  // The Front starts 1/4 inside Side left: its min end grows by g = 1/4 and the finger zone is the side's thickness z.
  describe('(d) an arch near the GROWING end: its rebased start 1e-6 inside versus outside the finger zone', () => {
    const FRONT_X = 0.25;
    const plain = () => corner(FRONT_X, 12.25);
    const zoneOf = () => { setup(plain()); expect(boxJoint()).toBeNull(); return { g: part('f').length - 12.25, z: fingerSets(part('f'))[0]!.depth }; };
    it.each([['inside', -1e-6, false], ['outside', 1e-6, true]] as const)('%s', (_n, delta, clear) => {
      const { g, z } = zoneOf();
      expect(g).toBeCloseTo(0.25, 12);
      expect(z).toBeGreaterThan(g + 0.01);
      const pre = z - g + delta;
      const r = bothOrders(plain(), corner(FRONT_X, 12.25, { curves: [archAt(pre, 3)] }), boxJoint, (gg) => s().addCurves('f', [strip(archAt(pre + gg, 3))]));
      if (clear) {
        expect([r.a, r.b]).toEqual([null, null]);
        expect(normal(r.featureFirst)).toEqual(normal(r.jointFirst));
      } else {
        expect(r.a).toBe(boxFeatureInTheWay('Front', 'curve'));
        expect(r.b).toBe(boxMoveClear('Front'));
      }
    });
  });

  it('(e) the in-zone control: an arch reaching the fingers refuses both ways, naming Front', () => {
    const r = bothOrders(corner(0.25, 12.25), corner(0.25, 12.25, { curves: [archAt(0.1, 3)] }), boxJoint, (g) => s().addCurves('f', [strip(archAt(0.1 + g, 3))]));
    expect(r.a).toBe(boxFeatureInTheWay('Front', 'curve'));
    expect(r.b).toBe(boxMoveClear('Front'));
  });

  it('an UNEVEN corner (Pass 2): a curve in the taller Side\'s plain margin at its jointed end refuses both ways (the zone is whole J)', () => {
    // The chest's corner: the Side 8" tall from the floor, the Front 6" tall carried 2" up, 5/16" fingers (an odd count).
    const uneven = (curves: CurveCut[] = []): SloydDocument => docOf([
      createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: FRONT_L, width: 6, thickness: 0.75, position: [0.5, 2, 0] }),
      createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', rotation: 90, length: 17.5, width: 8, thickness: 0.5, position: [0, 0, 0], curves }),
    ]);
    const joint: Joint = () => s().boxJointCorners(['f', 'l'], 5 / 16, false);
    setup(uneven());
    expect(joint()).toBeNull();
    const set = fingerSets(part('l'))[0]!;
    expect(set.span).toBeDefined();                                                      // premise: read by Pass 2
    expect(fingerJointZones(part('l'))[0]!.region.width).toEqual([0, 8]);              // the refusal zone: whole J
    const jointOnly = s().doc;
    // The Side never moves: the same stored curve is the same world curve both ways. Width [0, 1/2] of the bottom edge,
    // inside the plain margin [0, 2], at the end the fingers are on.
    const margin = { id: 'c1', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: set.end, start: 0.1, span: 1, rise: 0.5 }) } as CurveCut;
    setup(uneven([margin]));
    expect(joint()).toBe(boxFeatureInTheWay('Side left', 'curve'));
    setup(jointOnly);
    expectRefused(() => s().addCurves('l', [strip(margin)]), boxMoveClear('Side left'));
  });
});

// ---- Shape-linked users (Review Focus 1 and 2) -------------------------------------------------------------------------

/** Users `a` (plain) and `b` (mirrored: its own flag) of one Shape holding `shared`, plus Side left for a corner with `b`. */
function linked(shared: Board): SloydDocument {
  const user = (id: string, name: string, position: [number, number, number], mirrored: boolean): ShapedBoard =>
    ({ id, name, position, rotation: 0, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
  return {
    ...docOf([user('a', 'Front A', [0, 0, 0], false), user('b', 'Front B', [0, 0, 20], true)], { bandTypes: [BUILT_IN_BAND, SOLID] }),
    shapes: [{ id: 's1', ...sharedOf(shared) }],
  };
}
const noZone = (b: Board) => notClear(b, dovetailJointZones(b), s().doc.bandTypes);

describe('Shape-linked users (Review Focus 2): a feature added via one lands on the other, judged equally', () => {
  const shared = () => ({ ...side(), id: 'x', name: 'X', length: 20 });
  beforeEach(() => setup(linked(shared())));

  it('premise: the second user is mirrored along J, its jointed end on the other side', () => {
    expect(dovetailsOf(part('a'))[0]!.end).toBe('min');
    expect(dovetailsOf(part('b'))[0]!.end).toBe('max');
  });

  it.each([['a', 'min'], ['b', 'max']] as const)('a curve added via %s reaching the jointed end refuses (the other user\'s end is its mirror)', (via, from) => {
    const reach = archCurve({ through: 'thickness', along: 'length', side: 'min', from, start: 0.2, span: 6, rise: 1 });
    expect(dovetailsOf(part(via))[0]!.end).toBe(from);
    expectRefused(() => s().addCurves(via, [reach]), dovetailMoveClear(via === 'a' ? 'Front A' : 'Front B'));
  });

  it.each([['a', 'b', 'min'], ['b', 'a', 'max']] as const)('a clear curve added via %s lands on %s, clear there too (no zone hit on either)', (via, other, from) => {
    const clear = archCurve({ through: 'thickness', along: 'length', side: 'min', from, start: 8, span: 6, rise: 1 });
    succeeds(() => s().addCurves(via, [clear]));
    expect(part(other).curves).toHaveLength(1);
    expect(noZone(part(via))).toEqual([]);
    expect(noZone(part(other))).toEqual([]);
  });

  it('an edit that makes the shared curve reach the zone refuses via the OTHER user too', () => {
    const arch = (start: number) => archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start, span: 6, rise: 1 });
    succeeds(() => s().addCurves('a', [arch(8)]));
    const id = part('a').curves[0]!.id;
    // b's world curve is the mirror: its own stations are from the max end.
    const bArch = (start: number) => archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'max', start, span: 6, rise: 1 });
    expectRefusedAfterOne(() => s().updateCurve('b', id, bArch(0.2)), dovetailMoveClear('Front B'));
  });
});
function expectRefusedAfterOne(run: () => string | null, sentence: string) {
  const before = s().doc;
  const n = s().past.length;
  expect(run()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(s().past.length).toBe(n);
}

describe('a MIRRORED linked half-blind front (Review Focus 1): the show-face slab follows the mirror', () => {
  const front = () => ({ ...halfBlind(), id: 'x' });
  beforeEach(() => setup(linked(front())));

  it.each(['a', 'b'] as const)('via %s: the show-face loop is stored; the inside-face loop refuses', (via) => {
    expect(dovetailsOf(part(via))[0]!.outside).toBe('max');
    succeeds(() => s().addProfiles(via, [loop('x', 0.25, 'roundover', 'max')]));
    expect(noZone(part('a'))).toEqual([]);
    expect(noZone(part('b'))).toEqual([]);
    setup(linked(front()));
    expectRefused(() => s().addProfiles(via, [loop('x', 0.25, 'roundover', 'min')]), dovetailMoveClear(via === 'a' ? 'Front A' : 'Front B'));
  });
});

describe('the PLANNER on a mirrored linked front (Review Focus 1)', () => {
  // The Front is a Shape's mirrored user, so the corner it makes is written into the Shape through the mirror.
  const planned = (face: 'min' | 'max'): SloydDocument => {
    const shapeBoard = createBoard({ id: 'x', name: 'Front', posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, profiles: [loop('p1', 3 / 16, 'roundover', face)] });
    const side = createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [0, 0, 0] });
    const b: ShapedBoard = { id: 'b', name: 'Front', position: [0.5, 0, 0], rotation: 0, shape: 's1', mirrored: true };
    return { ...docOf([b, side]), shapes: [{ id: 's1', ...sharedOf(shapeBoard) }] };
  };
  const run = () => s().dovetailCorners(['b', 'l'], 8, null, false, 'half-blind', null, null, 'ends');

  it('the show-face loop: planned, the pins on the show face', () => {
    setup(planned('max'));
    succeeds(run);
    expect(dovetailsOf(part('b')).map((d) => [d.role, d.outside])).toEqual([['pins', 'max']]);
    expect(part('b').profiles).toHaveLength(1);
  });

  it('the inside-face loop refuses, naming the Front, with no undo entry', () => {
    setup(planned('min'));
    const sentence = run();
    expect(sentence).toBe(dovetailFeatureInTheWay('Front', 'edge profile'));
    expect(s().past.length).toBe(0);
  });
});

describe('a front in a MIRRORED INSTANCE: the mirror runs across its thickness (Review Focus 1)', () => {
  // The front stands turned 90, so its thickness runs along X: the instance's mirror reflects that axis and turns the world
  // part (270), while its stored `outside` stays the part-local show face.
  const inst = (mirrored: boolean): SloydDocument => ({
    ...docOf([]),
    instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [30, 0, 0], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }],
    definitions: [{ id: 'd1', boards: [halfBlind({ rotation: 90 })], instances: [], hardware: [] }],
  });
  const path = 'i1/f';
  const world = (m: boolean) => { setup(inst(m)); return worldParts(s().doc).find((b) => b.id === path)!; };

  it('premise: the mirror turns the world part and keeps the pins\' show face part-local', () => {
    expect(world(false).rotation).toBe(90);
    const w = world(true);
    expect(w.rotation).toBe(270);
    expect(dovetailsOf(w)[0]!.outside).toBe('max');
  });

  it.each([false, true])('mirrored %s: the show-face loop is stored; the inside-face loop refuses', (m) => {
    setup(inst(m));
    succeeds(() => s().addProfiles(path, [loop('x', 0.25, 'roundover', 'max')]));
    expect(noZone(worldParts(s().doc).find((b) => b.id === path)!)).toEqual([]);
    setup(inst(m));
    expectRefused(() => s().addProfiles(path, [loop('x', 0.25, 'roundover', 'min')]), dovetailMoveClear(nameOf(path)));
  });
});
const nameOf = (id: string) => { const b = worldParts(s().doc).find((x) => x.id === id)!; return displayNames(s().doc).get(id) ?? b.name; };

// ---- fu 660 (the user's ruling 2026-12-10, reversing JF-SD3): a RE-PLAN keeps an overlap that was already there --------------

describe('fu 660: Dovetail the corners again over a KEPT overlap plans; only a feature the re-plan NEWLY reaches refuses', () => {
  /** The corner dovetailed through, then an arch put into the Front's joint zone as a later resize would leave it (KEPT, noted). */
  const kept = (start: number) => {
    setup(corner(0.5, FRONT_L));
    expect(through()).toBeNull();
    const d = s().doc;
    setup({ ...d, boards: (d.boards as Board[]).map((b) => (b.id === 'f' ? { ...b, curves: [archAt(start)] } : b)) });
  };

  it('premise: the arch overlaps the stored joint and is noted; a first plan over it refuses as before', () => {
    kept(0.1);
    expect(dovetailOverlapNotes(part('f'), s().doc.bandTypes)).toHaveLength(1);
    // The same arch where the joint WILL be, on the unjointed corner (the Front already reaching across the Side): refused.
    setup(corner(0, FRONT_L, { curves: [archAt(0.1)] }));
    expect(through()).toBe(dovetailFeatureInTheWay('Front', 'curve'));
  });

  it('the re-plan is taken (one undo entry), and the overlap is still kept and noted', () => {
    kept(0.1);
    const n = s().past.length;
    expect(through()).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expect(part('f').curves).toHaveLength(1);
    expect(dovetailOverlapNotes(part('f'), s().doc.bandTypes)).toHaveLength(1);
  });

  it('a feature clear of the old zone that the DEEPER re-planned zone reaches still refuses', () => {
    setup(corner(0.5, FRONT_L));
    expect(through()).toBeNull();
    const d = s().doc;
    const depth = dovetailsOf(part('f'))[0]!.depth;
    // The Side thickened by 1/4": the re-plan's zone runs 1/4" deeper into the Front. An arch starting between the two depths.
    setup({ ...d, boards: (d.boards as Board[]).map((b) => (b.id === 'l' ? { ...b, thickness: b.thickness + 0.25 }
      : b.id === 'f' ? { ...b, curves: [archAt(depth + 0.1)] } : b)) });
    expect(dovetailOverlapNotes(part('f'), s().doc.bandTypes)).toEqual([]);
    expectRefused(through, dovetailFeatureInTheWay('Front', 'curve'));
  });
});

describe('fu 660: the same for BOX JOINTS, and a kept overlap is exempt only at ITS end', () => {
  const box: Joint = () => s().boxJointCorners(['f', 'l'], 0.75, false);
  const withArch = (start: number) => {
    const d = s().doc;
    setup({ ...d, boards: (d.boards as Board[]).map((b) => (b.id === 'f' ? { ...b, curves: [archAt(start)] } : b)) });
  };

  it('Box joint the corners again over an arch kept in the finger zone plans; the overlap is still noted', () => {
    setup(corner(0.5, FRONT_L));
    expect(box()).toBeNull();
    withArch(0.1);
    expect(boxOverlapNotes(part('f'), s().doc.bandTypes)).toHaveLength(1);
    const n = s().past.length;
    expect(box()).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expect(boxOverlapNotes(part('f'), s().doc.bandTypes)).toHaveLength(1);
  });

  it('an arch kept at the jointed min end does not excuse the FREE max end being jointed over another feature', () => {
    // The Front jointed at its min end; an arch kept there, and a second (clear today) at the far end. A Side at the far end
    // makes the re-plan joint BOTH ends: the far arch was in no stored zone, so it refuses as on a first plan.
    setup(corner(0.5, FRONT_L));
    expect(through()).toBeNull();
    const d = s().doc;
    const L = part('f').length;
    const far: CurveCut = { id: 'y', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'max', start: 0.1, span: 4, rise: 1 }) } as CurveCut;
    const right = createBoard({ id: 'r', name: 'Side right', posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [L - 0.5, 0, 0] });   // the Front already reaching across it: no growth, its zone at the old end
    setup({ ...d, boards: [...(d.boards as Board[]).map((b) => (b.id === 'f' ? { ...b, curves: [archAt(0.1), far] } : b)), right] });
    expectRefused(() => s().dovetailCorners(['f', 'l', 'r'], 8, null, false, 'through'), dovetailFeatureInTheWay('Front', 'curve'));
    // The SAME arch, kept at the min end, run on into the far end's zone: kept at the min end only, so the far end refuses.
    const long: CurveCut = { id: 'x', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 0.1, span: L - 0.2, rise: 1 }) } as CurveCut;
    setup({ ...d, boards: [...(d.boards as Board[]).map((b) => (b.id === 'f' ? { ...b, curves: [long] } : b)), right] });
    expectRefused(() => s().dovetailCorners(['f', 'l', 'r'], 8, null, false, 'through'), dovetailFeatureInTheWay('Front', 'curve'));
    // The control: without the far arch, both ends plan (the kept one exempt at the min end).
    setup({ ...d, boards: [...(d.boards as Board[]).map((b) => (b.id === 'f' ? { ...b, curves: [archAt(0.1)] } : b)), right] });
    expect(s().dovetailCorners(['f', 'l', 'r'], 8, null, false, 'through')).toBeNull();
  });
});
