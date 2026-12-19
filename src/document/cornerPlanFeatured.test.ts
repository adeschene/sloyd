import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { createBoard, createDocument } from './document';
import type { AngleCut, BandType, Board, CurveCut, Lean, ProfileCut, SloydDocument } from './types';
import { dovetailsOf } from './dovetailModel';
import { builtDovetails } from './dovetails';
import { fingerSets } from './boxJoints';
import { boxOnDovetailEnd, boxPlainStock, boxFeatureInTheWay } from './boxJointText';
import { dovetailFeatureInTheWay, dovetailOnBoxEnd, dovetailPlainStock } from './dovetailText';
import { archCurve, cornerCurve } from './curves';
import { chamferCut, miterCut, taperCut } from './angleCuts';
import { BUILT_IN_BAND, BUILT_IN_BAND_ID, withBands } from './bandModel';
import { endFacing } from './geometry';
import { toWorld } from './snapPoints';
import { worldParts } from './tree';
import { profileView } from './profiles';
import { builtSwept } from './sweep';
import { boardBodies, bodyVolume } from './bodies';
import { loop } from './sweepFixtures';
import { expectIntersection, type FeaturedCase } from './featuredJointFixtures';

/**
 * Joints on featured parts, Task 3 (spec §4.1): the corner planner judges angle cuts, curves, edge profiles and bands by the
 * ONE predicate (`jointClear.ts` `notClear`) AFTER each end moves, with a half-blind or lipped pins part's show-face slab
 * from the PLAN (`JointKind.slab`); `featureOf` keeps only lean, round tenon and the other corner kind. Through the store
 * (`dovetailCorners`, `boxJointCorners`): a refusal leaves the document the SAME object and pushes no undo entry.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Drawer'), boards });
type Vec = [number, number, number];

const T_S = 0.5, T_FB = 0.75, IW = 12, ID = 16;
/**
 * A drawer (`store.dovetailCorners.test.ts`' with options): Front/Back 3/4" on edge along X (thickness on Z), the sides 1/2"
 * on edge along Z. `butt`: Front/Back between the sides, which run the full depth; `overlap`: Front/Back run the full width
 * (their ends already at the sides' outside faces, so they never move) and the sides butt in behind them. `hFront`: the
 * Front's and Back's height (an uneven corner when more than the sides' `h`). `turned`: the whole drawer turned a quarter
 * (Front/Back along Z at rotation `turned`, 90 or 270, the sides along X at rotation 0; the Front's show face is world X = 0).
 */
interface DrawerOpts { layout?: 'butt' | 'overlap'; h?: number; hFront?: number; turned?: 90 | 270; front?: Partial<Board>; side?: Partial<Board> }
function drawer(o: DrawerOpts = {}): Board[] {
  const { layout = 'butt', h = 6, hFront = h, turned } = o;
  const over = layout === 'overlap';
  const fbL = over ? IW + 2 * T_S : IW;
  const sL = over ? ID : ID + 2 * T_FB;
  const fbAt = over ? 0 : T_S;
  const sAt = over ? T_FB : 0;
  const [run, across] = turned !== undefined ? [2, 0] : [0, 2];
  const pos = (r: number, a: number): Vec => { const p: Vec = [0, 0, 0]; p[run] = r; p[across] = a; return p; };
  const posS = (r: number, a: number): Vec => { const p: Vec = [0, 0, 0]; p[across] = r; p[run] = a; return p; };
  const fb = (id: string, name: string, at: number, extra: Partial<Board> = {}) => createBoard({
    id, name, posture: 'on-edge', rotation: turned ?? 0, length: fbL, width: hFront, thickness: T_FB, position: pos(fbAt, at), ...extra,
  });
  const sd = (id: string, name: string, at: number, extra: Partial<Board> = {}) => createBoard({
    id, name, posture: 'on-edge', rotation: turned !== undefined ? 0 : 90, length: sL, width: h, thickness: T_S, position: posS(sAt, at), ...extra,
  });
  return [
    fb('f', 'Front', 0, o.front), fb('b', 'Back', ID + T_FB),
    sd('l', 'Side left', 0, o.side), sd('r', 'Side right', IW + T_S),
  ];
}
const IDS = ['f', 'b', 'l', 'r'];

/** The part-local thickness face of `b` at world `axis` = `at` (read through `toWorld`, never `endFacing`). */
function faceAt(b: Board, axis: number, at: number): 'min' | 'max' {
  const w = (t: number) => toWorld(b, { length: b.length / 2, width: b.width / 2, thickness: t })[axis]!;
  if (Math.abs(w(0) - at) <= 1e-9) return 'min';
  if (Math.abs(w(b.thickness) - at) <= 1e-9) return 'max';
  throw new Error(`no thickness face of ${b.name} at ${at}`);
}

/** A refusal: the sentence, the document the SAME object (and the same JSON), no undo entry. */
function expectRefused(run: () => string | null, sentence: string) {
  const before = s().doc;
  const json = JSON.stringify(before);
  expect(run()).toBe(sentence);
  expect(s().doc).toBe(before);
  expect(JSON.stringify(s().doc)).toBe(json);
  expect(s().past.length).toBe(0);
}
const dovetail = (ids: string[], joint: 'through' | 'half-blind' | 'lipped', o: { swap?: boolean; lipEdges?: 'ends' | 'ends-top' | 'all' } = {}) =>
  s().dovetailCorners(ids, 8, null, o.swap ?? false, joint, null, null, o.lipEdges ?? 'ends');
const boxJoint = (ids: string[]) => s().boxJointCorners(ids, 0.5, false);
const succeeds = (run: () => string | null) => {
  expect(run()).toBeNull();
  expect(s().past.length).toBe(1);
};

/** A FeaturedCase from a planned part `both` (the joint and the feature on one part): the joint alone has no profiles,
 *  curves or angle cuts; the feature alone has no `dovetails` key; plain has neither. */
function caseOf(both: Board): FeaturedCase {
  const { dovetails: _d, ...noJoint } = both;
  void _d;
  const bare = { curves: [], profiles: [], angleCuts: [] };
  return { name: both.name, plain: { ...noJoint, ...bare }, joint: { ...both, ...bare }, feature: noJoint as Board, both };
}

/** The oracle's volume identity (spec §3.4): vol(both) = vol(joint) + vol(feature) − vol(plain), 1e-9 relative; each half
 *  removes wood. */
function expectVolumes(c: FeaturedCase) {
  const vol = (b: Board) => boardBodies(b).reduce((t, body) => t + bodyVolume(body), 0);
  const [vp, vj, vf, vb] = [c.plain, c.joint, c.feature, c.both].map(vol) as [number, number, number, number];
  expect(vj).toBeLessThan(vp - 1e-6);
  expect(vf).toBeLessThan(vp - 1e-6);
  expect(Math.abs(vb - (vj + vf - vp)) / vp).toBeLessThanOrEqual(1e-9);
}

beforeEach(() => setup(docOf(drawer())));

describe('a show-face profile on a half-blind or lipped front (spec §3.2: the slab, from the PLAN)', () => {
  // A 3/16 roundover all round the show face: Auto lap on 3/4" is 1/4, and the swept check is CLOSED (a 1/4 roundover would
  // touch the slab's inner face and meet).
  const showLoop = (b: Board, face: 'min' | 'max', p: ProfileCut = loop('p1', 3 / 16, 'roundover', face)) => ({ ...b, profiles: [p] });

  it('the premise: the Front\'s show face (world Z = 0 unturned, X = 0 turned) is its thickness max at turn 0 and 90, min at 270', () => {
    expect(faceAt(drawer()[0]!, 2, 0)).toBe('max');
    expect(faceAt(drawer({ turned: 90 })[0]!, 0, 0)).toBe('max');
    expect(faceAt(drawer({ turned: 270 })[0]!, 0, 0)).toBe('min');
  });

  it.each([
    ['unturned', undefined],
    ['turned to 90 (Review Focus 1)', 90],
    ['turned to 270 (Review Focus 1: the show face on the OTHER part-local face)', 270],
  ] as const)('half-blind, %s: succeeds; the profiles unchanged; pins outside on the show face; the intersection holds', (_n, turned) => {
    const axis = turned !== undefined ? 0 : 2;
    const parts = drawer({ turned });
    const show = faceAt(parts[0]!, axis, 0);
    setup(docOf(parts.map((b) => (b.id === 'f' ? showLoop(b, show) : b))));
    const before = part('f').profiles;
    // Turned, the Front runs along Z and would rank first for the tails (RUN_RANK): Swap keeps the pins on it.
    succeeds(() => dovetail(IDS, 'half-blind', { swap: turned !== undefined }));
    const f = part('f');
    expect(f.profiles).toEqual(before);
    expect(dovetailsOf(f).map((d) => [d.role, d.outside, d.lap])).toEqual([['pins', show, 0.25], ['pins', show, 0.25]]);
    expect(builtDovetails(f)).toHaveLength(2);
    expect(builtSwept(profileView(f))).toHaveLength(1);
    expectIntersection(caseOf(f));
  });

  it.each([
    ['unturned', undefined],
    ['turned to 90', 90],
    ['turned to 270', 270],
  ] as const)('the control, %s: the same loop on the INSIDE face refuses', (_n, turned) => {
    const axis = turned !== undefined ? 0 : 2;
    const parts = drawer({ turned });
    const inside = faceAt(parts[0]!, axis, 0) === 'min' ? 'max' : 'min';
    setup(docOf(parts.map((b) => (b.id === 'f' ? showLoop(b, inside) : b))));
    expectRefused(() => dovetail(IDS, 'half-blind', { swap: turned !== undefined }), dovetailFeatureInTheWay('Front', 'edge profile'));
  });

  // Unturned, the Front's show face (world Z = 0) is its thickness max (the premise above).
  const thumb = (face: 'min' | 'max'): ProfileCut => ({ ...loop('p1', 0.375, 'thumbnail', face), depth: 3 / 16 });
  it('lipped, Ends and top, a 3/8 × 3/16 thumbnail on the show face: succeeds (J strip and slab)', () => {
    setup(docOf(drawer().map((b) => (b.id === 'f' ? showLoop(b, 'max', thumb('max')) : b))));
    const before = part('f').profiles;
    succeeds(() => dovetail(IDS, 'lipped', { lipEdges: 'ends-top' }));
    const f = part('f');
    expect(f.profiles).toEqual(before);
    expect(dovetailsOf(f).map((d) => [d.role, d.outside, d.lap, d.lip, d.lipEdges])).toEqual([
      ['pins', 'max', 0.25, 0.25, 'max'], ['pins', 'max', 0.25, 0.25, 'max'],
    ]);
    expect(builtDovetails(f)).toHaveLength(2);
    expect(builtSwept(profileView(f))).toHaveLength(1);
    // The volume half of the oracle (`expectIntersection`'s point grid keeps too few points clear of the lipped front's
    // many boundaries for its 600-point floor).
    expectVolumes(caseOf(f));
  });

  it('the same lipped front, Ends and top, its thumbnail on the INSIDE face: refuses', () => {
    setup(docOf(drawer().map((b) => (b.id === 'f' ? showLoop(b, 'min', thumb('min')) : b))));
    expectRefused(() => dovetail(IDS, 'lipped', { lipEdges: 'ends-top' }), dovetailFeatureInTheWay('Front', 'edge profile'));
  });

  it.each(['min', 'max'] as const)('half-blind, a 3/16 loop on the TAILS part (Side left), face %s: refuses (a tails end has no slab)', (face) => {
    // One corner (Front and Side left): the four-part drawer's two corners would give opposite pins faces at its two ends.
    setup(docOf(drawer().map((b) => (b.id === 'l' ? showLoop(b, face) : b))));
    expectRefused(() => dovetail(['f', 'l'], 'half-blind'), dovetailFeatureInTheWay('Side left', 'edge profile'));
  });

  it('the same front, Through: refuses (no slab)', () => {
    setup(docOf(drawer().map((b) => (b.id === 'f' ? showLoop(b, 'max') : b))));
    expectRefused(() => dovetail(IDS, 'through'), dovetailFeatureInTheWay('Front', 'edge profile'));
  });

  it('the same front, box-jointed: refuses (box joints have no slab)', () => {
    setup(docOf(drawer().map((b) => (b.id === 'f' ? showLoop(b, 'max') : b))));
    expectRefused(() => boxJoint(IDS), boxFeatureInTheWay('Front', 'edge profile'));
  });
});

describe('features clear of the joint, and in the way of it', () => {
  // ARCH-like: a 24" arch centred on the Front's and Back's bottom edges (30" long between 1/2" sides).
  const arch = (id: string): CurveCut =>
    ({ id, ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.5 }) }) as CurveCut;
  const chest = () => {
    const parts = drawer({ front: { length: 30 } });
    const back = parts[1]!;
    return [
      { ...parts[0]!, curves: [arch('c1')] }, { ...back, length: 30, curves: [arch('c2')] },
      parts[2]!, { ...parts[3]!, position: [30 + T_S, 0, 0] as Vec },
    ];
  };
  const archWorld = (b: Board) => {
    const c = b.curves[0]!;
    return toWorld(b, { length: c.start[0], width: c.start[1], thickness: 0 });
  };

  it.each([
    ['dovetails', () => dovetail(IDS, 'through')],
    ['box joints', () => boxJoint(IDS)],
  ] as const)('chest sides with a centred arch: %s succeed; the arch keeps its world place', (_k, run) => {
    setup(docOf(chest()));
    const before = ['f', 'b'].map((id) => archWorld(part(id)));
    succeeds(run);
    for (const [i, id] of ['f', 'b'].entries()) {
      expect(part(id).length).toBe(31);   // both ends grew 1/2 (the min end's move rebased the arch)
      const w = archWorld(part(id));
      for (let k = 0; k < 3; k += 1) expect(w[k]).toBeCloseTo(before[i]![k]!, 12);
    }
  });

  const chamfer = (b: Board): AngleCut =>
    ({ id: 'a1', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: 0.125, legAlong: 0.125 }, b) }) as AngleCut;
  it.each([
    ['dovetails', () => dovetail(IDS, 'through'), dovetailFeatureInTheWay('Side left', 'angle cut')],
    ['box joints', () => boxJoint(IDS), boxFeatureInTheWay('Side left', 'angle cut')],
  ] as const)('a chamfer along a side\'s top edge: %s refuse', (_k, run, sentence) => {
    setup(docOf(drawer().map((b) => (b.id === 'l' ? { ...b, angleCuts: [chamfer(b)] } : b))));
    expectRefused(run, sentence);
  });

  it.each([
    ['a taper reaching the Front\'s min end', (_b: Board) => taperCut({ face: 'thickness', from: 'max', end: 'min', amount: 0.125, start: 6 })],
    ['an end miter at the Front\'s min end', (b: Board) => miterCut({ end: 'min', across: 'width', longSide: 'max', ratio: 1 }, b)],
  ] as const)('%s (a moving end): refuses with the angle-cut sentence, never the cut one', (_n, cut) => {
    setup(docOf(drawer().map((b) => (b.id === 'f' ? { ...b, angleCuts: [{ id: 'a1', ...cut(b) } as AngleCut] } : b))));
    expectRefused(() => dovetail(IDS, 'through'), dovetailFeatureInTheWay('Front', 'angle cut'));
    expectRefused(() => boxJoint(IDS), boxFeatureInTheWay('Front', 'angle cut'));
  });

  describe('bands (an L: Front and Side left, the Front\'s far end free)', () => {
    const L = ['f', 'l'];
    // Solid edging 1/4 thick (iron-on tape is 0 thick: never judged, below).
    const SOLID: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    const banded = (side: { across: 'length' | 'width'; from: 'min' | 'max' }, type = SOLID.id) => ({
      ...docOf(drawer().map((b) => (b.id === 'f' ? { ...b, bands: withBands([], [side], type) } : b))), bandTypes: [BUILT_IN_BAND, SOLID],
    });
    // The Front's free end faces world +X (Side right is not selected).
    const far = () => endFacing(drawer()[0]!, 0, 1);
    it.each([
      ['dovetails', () => dovetail(L, 'through')],
      ['box joints', () => boxJoint(L)],
    ] as const)('a band on the far end\'s edge: %s succeed', (_k, run) => {
      setup(banded({ across: 'length', from: far() }));
      succeeds(run);
      expect(part('f').bands).toHaveLength(1);
    });
    it.each([
      ['dovetails', () => dovetail(L, 'through'), dovetailFeatureInTheWay('Front', 'edge banding')],
      ['box joints', () => boxJoint(L), boxFeatureInTheWay('Front', 'edge banding')],
    ] as const)('a band on a long edge: %s refuse', (_k, run, sentence) => {
      setup(banded({ across: 'width', from: 'max' }));
      expectRefused(run, sentence);
    });
    it('iron-on tape (0 thick) on a long edge: succeeds (a zero-thickness strip is never judged)', () => {
      expect(BUILT_IN_BAND.thickness).toBe(0);
      setup(banded({ across: 'width', from: 'max' }, BUILT_IN_BAND_ID));
      succeeds(() => dovetail(L, 'through'));
    });
  });
});

describe('still plain stock: a lean, a round tenon, the other corner kind (sentences unchanged)', () => {
  it('a lean', () => {
    const side = (id: string, name: string, x: number, lean?: Lean) => createBoard({
      id, name, posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [x, 0, 0], ...(lean ? { lean } : {}),
    });
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0.75, 29.25, 0] });
    setup(docOf([side('l', 'Side left', 0, { x: 0.05, z: 0, face: 'thickness' }), side('r', 'Side right', 24.75), top]));
    expectRefused(() => dovetail(['l', 'r', 't'], 'through'), dovetailPlainStock('Side left', 'lean'));
    expectRefused(() => boxJoint(['l', 'r', 't']), boxPlainStock('Side left', 'lean'));
  });
  it('a round tenon', () => {
    setup(docOf(drawer().map((b) => (b.id === 'b' ? { ...b, tenons: [{ id: 'rt', end: 'max' as const, diameter: 0.25, length: 0.5 }] } : b))));
    expectRefused(() => dovetail(IDS, 'through'), dovetailPlainStock('Back', 'round tenon'));
    expectRefused(() => boxJoint(IDS), boxPlainStock('Back', 'round tenon'));
  });
  it('a rectangular tenon (apron tenons spec §6): the round tenon\'s sentence with `a tenon`', () => {
    const rt = { id: 'rt', end: 'max' as const, length: 0.5, width: 2, widthFrom: 'min' as const, widthInset: 1, thickness: 0.25, thicknessFrom: 'min' as const, thicknessInset: 0.25 };
    setup(docOf(drawer().map((b) => (b.id === 'b' ? { ...b, rectTenons: [rt] } : b))));
    const before = s().doc;
    expectRefused(() => dovetail(IDS, 'through'), dovetailPlainStock('Back', 'tenon'));
    expectRefused(() => boxJoint(IDS), boxPlainStock('Back', 'tenon'));
    expect(s().doc).toBe(before);
    expect(dovetailPlainStock('Back', 'tenon')).toBe('Back has a tenon — dovetails work on plain stock for now.');
    expect(boxPlainStock('Back', 'tenon')).toBe('Back has a tenon — box joints work on plain stock for now.');
  });
  it('mortises (apron tenons spec §6: an end move would leave them behind)', () => {
    const m = { id: 'm', face: 'thickness' as const, from: 'min' as const, along: 'length' as const, alongFrom: 'min' as const, station: 6, acrossFrom: 'min' as const, inset: 3, long: 1, short: 0.25, depth: 0.25 };
    setup(docOf(drawer().map((b) => (b.id === 'b' ? { ...b, mortises: [m] } : b))));
    const before = s().doc;
    expectRefused(() => dovetail(IDS, 'through'), dovetailPlainStock('Back', 'mortises'));
    expectRefused(() => boxJoint(IDS), boxPlainStock('Back', 'mortises'));
    expect(s().doc).toBe(before);
    expect(dovetailPlainStock('Back', 'mortises')).toBe('Back has mortises — dovetails work on plain stock for now.');
  });
  it('box joints then dovetails, and dovetails then box joints', () => {
    succeeds(() => boxJoint(IDS));
    expect(fingerSets(part('f')).length).toBeGreaterThan(0);
    setup(s().doc);
    // Mixed corner joints R1 (fu 503): the same corners, so the same ENDS: the per-end sentence (the plain-stock one is gone).
    expectRefused(() => dovetail(IDS, 'through'), dovetailOnBoxEnd('Front', 'length', 'min'));
    setup(docOf(drawer()));
    succeeds(() => dovetail(IDS, 'through'));
    setup(s().doc);
    expectRefused(() => boxJoint(IDS), boxOnDovetailEnd('Front', 'length', 'min'));
  });
});

describe('judged AFTER the end moves (spec §4.1)', () => {
  /** A 2" arch on `b`'s bottom edge whose near end sits at world `along` = `w` on the run axis `k`, measured from the part's
   *  world-min end (`endFacing`: the stored station is read from that end). */
  const archAt = (b: Board, k: number, w: number): CurveCut => {
    const from = endFacing(b, k, -1);
    return { id: 'c1', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from, start: w - b.position[k]!, span: 2, rise: 0.5 }) } as CurveCut;
  };
  const L = ['f', 'l'];

  it('a growing end (through, the Front\'s min end runs 1/2" out to world X = 0; its zone is X [0, 1/2]): an arch from X = 0.51 succeeds', () => {
    const parts = drawer();
    setup(docOf(parts.map((b) => (b.id === 'f' ? { ...b, curves: [archAt(b, 0, 0.51)] } : b))));
    succeeds(() => dovetail(L, 'through'));
    const f = part('f');
    expect(f.length).toBe(IW + T_S);
    expect(f.position[0]).toBe(0);
  });
  it('the control: on a Front already at X = 0 (the overlap layout: it never moves), an arch from X = 0.49 is in the zone and refuses', () => {
    const parts = drawer({ layout: 'overlap' });
    setup(docOf(parts.map((b) => (b.id === 'f' ? { ...b, curves: [archAt(b, 0, 0.49)] } : b))));
    expectRefused(() => dovetail(L, 'through'), dovetailFeatureInTheWay('Front', 'curve'));
  });

  // Half-blind, the side takes the tails: its front end stops `lap` (1/4) short of the Front's outside face, at world Z =
  // 1/4, and its zone runs `3/4 − 1/4` back from there, to world Z = 3/4.
  it.each([
    ['0.01" outside the zone\'s final inner face (world Z = 0.76): succeeds', 0.76, null],
    ['0.01" inside it (world Z = 0.74): refuses', 0.74, dovetailFeatureInTheWay('Side left', 'curve')],
  ] as const)('a shrinking end (half-blind tails): an arch %s', (_n, w, sentence) => {
    const parts = drawer();
    setup(docOf(parts.map((b) => (b.id === 'l' ? { ...b, curves: [archAt(b, 2, w)] } : b))));
    if (sentence === null) {
      succeeds(() => dovetail(L, 'half-blind'));
      const l = part('l');
      expect(l.length).toBe(ID + 2 * T_FB - 0.25);
      expect(l.position[2]).toBe(0.25);
    } else {
      expectRefused(() => dovetail(L, 'half-blind'), sentence);
    }
  });
});

describe('an uneven corner (the Front 2" taller than the sides; the overlap layout, so the Front never moves)', () => {
  it('a show-face loop running round the Front\'s plain margins is clear (the slab covers the whole J)', () => {
    const parts = drawer({ layout: 'overlap', hFront: 8 });
    setup(docOf(parts.map((b) => (b.id === 'f' ? { ...b, profiles: [loop('p1', 3 / 16, 'roundover', faceAt(b, 2, 0))] } : b))));
    succeeds(() => dovetail(IDS, 'half-blind'));
    const f = part('f');
    expect(dovetailsOf(f).every((d) => d.plainMax === 2)).toBe(true);
    expect(f.profiles).toHaveLength(1);
  });
  it('a corner curve in the plain margin, inside the zone, refuses (the zone is the whole J)', () => {
    const parts = drawer({ layout: 'overlap', hFront: 8 });
    const f0 = parts[0]!;
    const uFrom = endFacing(f0, 0, -1), vFrom = endFacing(f0, 1, 1);
    const corner = { id: 'c1', ...cornerCurve({ through: 'thickness', uFrom, vFrom, radius: 1 }) } as CurveCut;
    setup(docOf(parts.map((b) => (b.id === 'f' ? { ...b, curves: [corner] } : b))));
    expectRefused(() => dovetail(IDS, 'half-blind'), dovetailFeatureInTheWay('Front', 'curve'));
  });
});
