import { describe, expect, it } from 'vitest';
import type { AngleCut, Board, Definition, HoleRow, Instance, ShapedBoard, SloydDocument } from './types';
import { sharedOf } from './links';
import type { Units } from '../units/length';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { boardExtents } from './geometry';
import { chooseFace, slopeOf } from './lean';
import { levelPlan } from './levelEnds';
import { mirrorPart } from './frames';
import { linkByRole } from './roleLinks';
import { partAxis, rungEntryOf } from './legSockets';
import { partGeometry } from './bodies';
import { worldBodies } from './drawing';
import { fromWorld, toWorld } from './snapPoints';
import { depthAtCross, mirrorAngleCut } from './angleCuts';
import { displayNames, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { holeInstances } from './holes';
import { cutEntry, holeFaults } from './holeFaults';
import { dowelJoints } from './dowelJoints';
import { checkDesign, type DesignLimits } from './designCheck';
import { boreAlongAxis } from './legSockets';
import { squareStoolDocument } from './stoolFixture';
import { rungLine, stretcherPlan } from './stretchers';
import { STRETCHER_NOT_SQUARE } from './stretcherText';
import {
  apronFrame, apronOf, apronPlan, apronRefitPlan, defaultLegDepth, defaultTop, type ApronFrame, type ApronOptions, type ApronPlan,
  type ApronRefitPlan,
} from './aprons';
import {
  APRON_CONTAINERS, APRON_NOT_SQUARE, APRON_SIZE_POSITIVE, APRON_TOO_FEW, apronAmbiguous, apronClosureDisagrees, apronDifferentHoles, apronLinkedDisagree,
  apronBoreFaulted, apronEndTooSteep, apronLegBoreFaulted, apronLinkNote, apronMirrored, apronOutOfReach, apronTaken, apronTooSteep, apronTurned,
  apronTurnedLeg,
} from './apronText';

type V3 = [number, number, number];
const IN: Units = { display: 'imperial-fractional', precision: 16 };
const MM: Units = { display: 'metric-mm', precision: 16 };
const O = { top: 16, width: 3, thickness: 0.75, offset: 0 };

const legsOf = (doc: SloydDocument) => worldParts(flatDocument(doc));
const named = (doc: SloydDocument, name: string) => legsOf(doc).find((b) => b.name === name)!;

function frameOf(a: Board, b: Board, o = O, units = IN): ApronFrame {
  const f = apronFrame(a, b, o, units);
  if (typeof f === 'string') throw new Error(f);
  return f;
}

/** The apron as a part, from its frame. */
const apronPart = (f: ApronFrame, o = O): Board => createBoard({
  name: 'Apron', posture: 'on-edge', rotation: f.rotation, length: f.length, width: o.width, thickness: o.thickness,
  position: f.position, angleCuts: f.angleCuts,
});

/** Where `leg`'s axis crosses y = h (independent of `rungLine`). */
function axisPoint(leg: Board, h: number): V3 {
  const { p, u } = partAxis(leg);
  const t = (h - p[1]) / u[1];
  return [p[0] + t * u[0], h, p[2] + t * u[2]];
}

/** A deterministic PRNG (mulberry32), so a sampled check is the same every run. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The signed distance of world point `p` from `leg`'s entry face plane (the face toward `other`), positive outward. The
 *  leg's own frame is a rotation, so a local coordinate difference is a world distance. */
function entryPlaneDistance(leg: Board, other: Board, h: number, p: readonly number[]): number {
  const a = axisPoint(leg, h);
  const b = axisPoint(other, h);
  const d = [b[0] - a[0], 0, b[2] - a[2]];
  const n = Math.hypot(d[0]!, d[2]!);
  const { face, from } = rungEntryOf(leg, [d[0]! / n, 0, d[2]! / n]);
  const q = fromWorld(leg, p)[face];
  return from === 'max' ? q - leg[face] : 0 - q;
}

/** 400 points sampled on the kept body's faces cut by `cut` (`partGeometry`), in the world. */
function cutFacePoints(apron: Board, cut: AngleCut, n = 400): V3[] {
  const faces = partGeometry(apron).bodies.flatMap((body) => body.faces.filter((f) => f.cut === cut.id));
  expect(faces.length).toBeGreaterThan(0);
  const r = rng(480);
  const out: V3[] = [];
  for (let i = 0; i < n; i += 1) {
    const f = faces[i % faces.length]!;
    const w = f.verts.map(() => r());
    const s = w.reduce((x, y) => x + y, 0);
    const p = [0, 1, 2].map((k) => f.verts.reduce((acc, v, j) => acc + v[k]! * w[j]!, 0) / s);
    out.push(toWorld(apron, { length: p[0]!, width: p[1]!, thickness: p[2]! }));
  }
  return out;
}

/** Whether world point `p` is strictly inside any of `leg`'s leaned bodies (deeper than 1e-9). */
function insideLeg(leg: Board, p: readonly number[]): boolean {
  return worldBodies(leg).some((body) => (body.box
    ? [0, 1, 2].every((i) => p[i]! > body.box!.min[i]! + 1e-9 && p[i]! < body.box!.max[i]! - 1e-9)
    : body.planes.every((pl) => pl.m[0]! * p[0]! + pl.m[1]! * p[1]! + pl.m[2]! * p[2]! + pl.c > 1e-9)));
}

const apronVerts = (apron: Board): V3[] => partGeometry(apron).bodies.flatMap((body) => body.faces.flatMap((f) =>
  f.verts.map((v) => toWorld(apron, { length: v[0], width: v[1], thickness: v[2] }))));

const cutAt = (f: ApronFrame, end: 'min' | 'max') => f.angleCuts.find((c) => c.from === end)!;

/** The end cuts' numbers match to 1e-9, every flag exactly. */
function expectSameCut(a: AngleCut, b: AngleCut) {
  expect([a.kind, a.face, a.from, a.along, a.alongFrom, a.across?.from]).toEqual([b.kind, b.face, b.from, b.along, b.alongFrom, b.across?.from]);
  a.points.flat().forEach((v, i) => expect(Math.abs(v - b.points.flat()[i]!)).toBeLessThanOrEqual(1e-9));
  expect(Math.abs((a.across?.rise ?? 0) - (b.across?.rise ?? 0))).toBeLessThanOrEqual(1e-9);
}

/** Every end cut lies on its leg's entry face (400 samples each, 1e-9) and no apron vertex is inside either leg. */
function expectSeated(f: ApronFrame, legs: readonly [Board, Board], o = O) {
  const apron = apronPart(f, o);
  const ym = o.top - o.width / 2;
  expect(f.angleCuts.length).toBe(2);
  for (const [i, end] of (['min', 'max'] as const).entries()) {
    const leg = legs[f.legOf[i]]!;
    const other = legs[1 - f.legOf[i]]!;
    for (const p of cutFacePoints(apron, cutAt(f, end))) expect(Math.abs(entryPlaneDistance(leg, other, ym, p))).toBeLessThanOrEqual(1e-9);
    // The centre line's end point, too, lies on that face.
    expect(Math.abs(entryPlaneDistance(leg, other, ym, f.ends[i]))).toBeLessThanOrEqual(1e-9);
  }
  // No short end (Task 4 review): the apron's extreme vertex along the run at each end (its long point) lies on that end's
  // leg's entry plane, so no gap stands between an end and its leg.
  const verts = apronVerts(apron);
  for (const i of [0, 1] as const) {
    const leg = legs[f.legOf[i]]!;
    const other = legs[1 - f.legOf[i]]!;
    const low = f.ends[i][f.axis] < f.ends[1 - i][f.axis];
    const run = verts.map((v) => v[f.axis]);
    const extreme = verts[run.indexOf(low ? Math.min(...run) : Math.max(...run))]!;
    expect(Math.abs(entryPlaneDistance(leg, other, ym, extreme))).toBeLessThanOrEqual(1e-9);
  }
  for (const v of apronVerts(apron)) for (const leg of legs) expect(insideLeg(leg, v)).toBe(false);
}

/** The fixture's legs (stoolFixture's `legs`) with rake `rakeDeg`, square-set, through the load gate and linked by role. */
function stoolWithRake(rakeDeg: number): SloydDocument {
  const turned180 = (b: Board): Board => {
    const e = boardExtents(b);
    return { ...b, rotation: ((b.rotation + 180) % 360) as Board['rotation'], position: [0 - (b.position[0] + e[0]), b.position[1], 0 - (b.position[2] + e[2])] };
  };
  const level = (b: Board): Board => {
    const p = levelPlan(b, IN);
    if (typeof p === 'string') throw new Error(p);
    return { ...b, length: p.length, position: p.position, angleCuts: p.angleCuts };
  };
  const x = slopeOf(12);
  const z = slopeOf(rakeDeg);
  const fr = createBoard({ name: 'Front right', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', position: [4.25, 0, 4.25],
    lean: { x, z, face: chooseFace(createBoard({ posture: 'upright' }), x, z), square: true } });
  const fl = { ...mirrorPart(fr), name: 'Front left' };
  const legs = [fr, fl, { ...turned180(fr), name: 'Back left' }, { ...turned180(fl), name: 'Back right' }].map(level);
  const doc = migrateDocument({ ...createDocument('Stool'), boards: legs });
  return linkByRole(doc, new Map(doc.boards.map((b) => [b.id, 'leg'])));
}

describe('rungLine takes its not-square sentence (one run function)', () => {
  it('defaults to the stretcher sentence and passes an apron its own', () => {
    const doc = squareStoolDocument();
    const fr = named(doc, 'Front right');
    const fl = named(doc, 'Front left');
    const nudged = { ...fl, position: [fl.position[0], fl.position[1], fl.position[2] + 0.01] as V3 };
    expect(rungLine(fr, nudged, 6)).toBe(STRETCHER_NOT_SQUARE);
    expect(rungLine(fr, nudged, 6, [fr.name, fl.name], APRON_NOT_SQUARE)).toBe(APRON_NOT_SQUARE);
  });
});

describe('apronFrame on the square stool', () => {
  const doc = squareStoolDocument();
  const fr = named(doc, 'Front right');
  const fl = named(doc, 'Front left');
  const br = named(doc, 'Back right');

  it('the front apron runs along X, turn 0, its centre plane through the axis points\' midpoint', () => {
    const f = frameOf(fr, fl);
    expect(f.axis).toBe(0);
    expect(f.rotation).toBe(0);
    const ym = O.top - O.width / 2;
    const midZ = (axisPoint(fr, ym)[2] + axisPoint(fl, ym)[2]) / 2;
    expect(Math.abs(f.position[2] + O.thickness / 2 - midZ)).toBeLessThanOrEqual(1e-9);
    expect(f.position[1]).toBe(O.top - O.width);
    // The legs at each end, min end first: the left leg is at world −X.
    expect(f.legOf).toEqual([1, 0]);
    expect(f.ends[0][0]).toBeLessThan(f.ends[1][0]);
    for (const e of f.ends) expect([e[1], Math.abs(e[2] - midZ) <= 1e-9]).toEqual([ym, true]);
  });

  it('both end cuts are compound end miters, mirror images by the flag flips of inv 44', () => {
    const f = frameOf(fr, fl);
    for (const c of f.angleCuts) {
      expect([c.kind, c.face, c.along]).toEqual(['miter', 'length', 'width']);
      expect(c.across).toBeDefined();
      expect(c.across!.rise).toBeGreaterThan(0);
      expect(c.across!.rise).toBeLessThanOrEqual(1);
    }
    expectSameCut(mirrorAngleCut(cutAt(f, 'min'), 'length'), cutAt(f, 'max'));
  });

  it('each front end cut lies on its leg\'s entry face; no apron vertex is inside a leg', () => {
    expectSeated(frameOf(fr, fl), [fr, fl]);
  });

  it('the stored length is the long-point distance, exact', () => {
    const f = frameOf(fr, fl);
    const apron = apronPart(f);
    const xs = apronVerts(apron).map((v) => v[0]);
    expect(Math.min(...xs)).toBeCloseTo(f.position[0], 12);
    expect(Math.max(...xs)).toBeCloseTo(f.position[0] + f.length, 12);
  });

  it('the side apron runs along Z, turn 90, its cuts compound with the rake in-plane', () => {
    const f = frameOf(fr, br);
    expect(f.axis).toBe(2);
    expect(f.rotation).toBe(90);
    for (const c of f.angleCuts) {
      expect([c.kind, c.face, c.along]).toEqual(['miter', 'length', 'width']);
      expect(c.across).toBeDefined();
    }
    // The in-plane slope (along the width) is the rake's, near tan 8° (the front apron's is the splay's, near tan 12°); the
    // across slope is small and second order (a lean toward a face slides that face along itself; only the two tilts
    // composed cant it), but present.
    const slope = (x: AngleCut) => Math.abs((x.points[1][1] - x.points[0][1]) / (x.points[1][0] - x.points[0][0]));
    expect(Math.abs(slope(cutAt(f, 'min')) - Math.tan((8 * Math.PI) / 180))).toBeLessThan(0.01);
    expect(Math.abs(slope(cutAt(frameOf(fr, fl), 'min')) - Math.tan((12 * Math.PI) / 180))).toBeLessThan(0.01);
    expectSameCut(mirrorAngleCut(cutAt(f, 'min'), 'length'), cutAt(f, 'max'));
    expectSeated(f, [fr, br]);
    // Min end first, in the apron's own frame: the end whose centre point is at the apron's local length 0.
    const apron = apronPart(f);
    // The centre line meets each end cut at that cut's depth on the section's centre.
    const mid = (x: AngleCut) => depthAtCross(x, apron, O.width / 2, O.thickness / 2);
    expect(Math.abs(fromWorld(apron, f.ends[0]).length - mid(cutAt(f, 'min')))).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(f.length - fromWorld(apron, f.ends[1]).length - mid(cutAt(f, 'max')))).toBeLessThanOrEqual(1e-9);
    expect(f.entries.map((_e, i) => rungEntryOf([fr, br][f.legOf[i]]!, i === 0 ? sideDir(f) : neg(sideDir(f)))))
      .toEqual(f.entries);
  });

  it('the back apron is seated too', () => {
    expectSeated(frameOf(named(doc, 'Back left'), br), [named(doc, 'Back left'), br]);
  });

  it('a top flush with the legs\' level tops reaches; 16.01 does not, naming the leg', () => {
    expect(typeof apronFrame(fr, fl, O, IN)).toBe('object');
    expect(apronFrame(fr, fl, { ...O, top: 16.01 }, IN)).toBe(apronOutOfReach('Front right'));
    expect(apronFrame(fl, fr, { ...O, top: 16.01 }, IN)).toBe(apronOutOfReach('Front left'));
  });

  it('a width taller than the leg\'s face is out of reach', () => {
    expect(apronFrame(fr, fl, { ...O, width: 16.5 }, IN)).toBe(apronOutOfReach('Front right'));
  });

  it('a thickness wider than the leg\'s face is out of reach (the face rectangle alone catches it)', () => {
    expect(apronFrame(fr, fl, { ...O, top: 12, thickness: 1.6 }, IN)).toBe(apronOutOfReach('Front right'));
  });

  it('legs not square at that height: the apron\'s own sentence', () => {
    const nudged = { ...fl, position: [fl.position[0], fl.position[1], fl.position[2] + 0.01] as V3 };
    expect(apronFrame(fr, nudged, O, IN)).toBe(APRON_NOT_SQUARE);
  });

  it('a metric document: the same frame (units do not change it)', () => {
    const noIds = (f: ApronFrame) => ({ ...f, angleCuts: f.angleCuts.map(({ id: _id, ...rest }) => rest) });
    expect(noIds(frameOf(fr, fl, O, MM))).toEqual(noIds(frameOf(fr, fl, O, IN)));
    expect(noIds(frameOf(fr, br, O, MM))).toEqual(noIds(frameOf(fr, br, O, IN)));
  });

  it('a kept offset moves the centre plane along the cross axis, still seated', () => {
    const o = { ...O, offset: 0.1 };
    const f0 = frameOf(fr, fl);
    const f = frameOf(fr, fl, o);
    expect(Math.abs(f.position[2] - (f0.position[2] + 0.1))).toBeLessThanOrEqual(1e-12);
    expectSeated(f, [fr, fl], o);
  });
});

/** The direction toward the apron's max end, along its run (world). */
function sideDir(f: ApronFrame): V3 {
  const d = [f.ends[1][0] - f.ends[0][0], 0, f.ends[1][2] - f.ends[0][2]];
  const n = Math.hypot(d[0]!, d[2]!);
  return [d[0]! / n, 0, d[2]! / n];
}
const neg = (v: V3): V3 => [0 - v[0], 0 - v[1], 0 - v[2]];

describe('apronFrame on a stool with rake 0', () => {
  const doc = stoolWithRake(0);
  const fr = named(doc, 'Front right');
  const fl = named(doc, 'Front left');
  const br = named(doc, 'Back right');

  it('the front apron sees only the splay: single-slope end miters, no across', () => {
    const f = frameOf(fr, fl);
    expect(f.angleCuts.length).toBe(2);
    for (const c of f.angleCuts) {
      expect([c.kind, c.face, c.along]).toEqual(['miter', 'length', 'width']);
      expect('across' in c).toBe(false);
    }
    expectSeated(f, [fr, fl]);
  });

  it('the side apron: a splay-only lean turns the leg about Z, so its Z face stays square to the run (square ends)', () => {
    const f = frameOf(fr, br);
    expect(f.angleCuts).toEqual([]);
    for (const [i, e] of f.ends.entries()) {
      const leg = [fr, br][f.legOf[i]]!;
      expect(Math.abs(entryPlaneDistance(leg, [fr, br][1 - f.legOf[i]]!, O.top - O.width / 2, e))).toBeLessThanOrEqual(1e-9);
    }
  });
});

describe('apronFrame between unleaned upright legs', () => {
  const a = createBoard({ name: 'Left post', posture: 'upright', length: 20, width: 1.5, thickness: 1.5, position: [0, 0, 0] });
  const b = createBoard({ name: 'Right post', posture: 'upright', length: 20, width: 1.5, thickness: 1.5, position: [12, 0, 0] });

  it('square ends, no angle cut, and length = 12 − 1.5 exactly', () => {
    const f = frameOf(a, b);
    expect(f.angleCuts).toEqual([]);
    expect(f.length).toBe(12 - 1.5);
    expect(f.position).toEqual([1.5, 13, 0.75 - 0.75 / 2]);
    expect(f.legOf).toEqual([0, 1]);
  });

  it('the same along Z, in either leg order', () => {
    const c = { ...b, position: [0, 0, 12] as V3 };
    const f = frameOf(c, a);
    expect([f.axis, f.rotation, f.length, f.angleCuts]).toEqual([2, 90, 10.5, []]);
    expect(f.position[2]).toBe(1.5);
  });

  it('a top above the posts is out of reach', () => {
    expect(apronFrame(a, b, { ...O, top: 20.01 }, IN)).toBe(apronOutOfReach('Left post'));
  });
});

describe('end too steep', () => {
  // A TURNED (not square-set) lean whose sightline is 40° off X, tilted 38°: the leg's thickness face is the one nearest the
  // run (rungEntryOf) yet it stands 50° off square to it, so the end cut's across slope is 0.768 / 0.640 ≈ 1.2 > 1. The leg
  // is 4 wide so the section still lands on that face (a centre line meeting a face more than 45° off square slides more
  // than half the thickness along it: on a square leg it would miss, out of reach). Built in code (past the loader's lean
  // bound; apronFrame does not judge the turn, the plan's leg refusal does).
  const lean = { x: 0.6, z: 0.5, face: 'width' as const };
  const twisted = createBoard({ name: 'Twisted', posture: 'upright', length: 30, width: 4, thickness: 1.5, position: [0, 0, 0], lean });
  const at = axisPoint(twisted, 20);
  const post = createBoard({ name: 'Post', posture: 'upright', length: 40, width: 1.5, thickness: 1.5, position: [at[0] + 12, 0, at[2] - 0.75] });
  const o = { top: 20.1, width: 0.2, thickness: 0.1, offset: 0 };

  it('a leg whose face crosses the apron steeper than 1 in 1 refuses', () => {
    expect(apronFrame(twisted, post, o, IN)).toBe(apronEndTooSteep('Twisted'));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The add plan (Task 5): dowels, default depths, stagger, linked reuse.

const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const violations = (doc: SloydDocument) => checkDesign(flatDocument(doc), NO_LIMITS).map((v) => `${v.kind}:${v.parts.join(',')}`);
const pairOf = (doc: SloydDocument, a: string, b: string): [string, string] =>
  [worldParts(doc).find((x) => x.name === a)!.id, worldParts(doc).find((x) => x.name === b)!.id];
/** The stool's defaults: Top 16 (the legs' levelled tops), 3 x 3/4, two 3/8" dowels, Depth in leg 5/16" (`defaultLegDepth`,
 *  pinned below), Depth in apron 1". */
const D: ApronOptions = { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 };

function planOf(doc: SloydDocument, legIds: [string, string], o: ApronOptions = D): ApronPlan {
  const p = apronPlan(doc, legIds, o);
  if (typeof p === 'string') throw new Error(p);
  return p;
}

/** The plan applied by hand (Task 7's store does this): the apron into the root, each leg's holes through `mapWorld`. */
function applyPlan(doc: SloydDocument, p: ApronPlan): SloydDocument {
  let out: SloydDocument = { ...doc, boards: [...doc.boards, p.apron] };
  for (const e of p.legs) out = mapWorld(out, (w) => w.map((b) => (b.id === e.id ? { ...b, holes: e.holes } : b)));
  return out;
}
const add = (doc: SloydDocument, a: string, b: string, o: ApronOptions = D) => applyPlan(doc, planOf(doc, pairOf(doc, a, b), o));
const holeCounts = (doc: SloydDocument) => Object.fromEntries(worldParts(doc).filter((b) => b.posture === 'upright').map((b) => [b.name, b.holes.length]));
const inWood = (b: Board, r: HoleRow) => (r.depth as number) - (cutEntry(b, holeInstances(b, r)[0]!)?.run ?? 0);
const allClear = (doc: SloydDocument) => worldParts(doc).every((b) => b.holes.every((r) => holeFaults(b, r, { camPairs: false }).length === 0));

describe('apronPlan on the square stool', () => {
  const doc = squareStoolDocument();
  const front = pairOf(doc, 'Front right', 'Front left');

  it('the defaults: Top 16 (a flush top); defaultLegDepth 5/16" for every pair (pinned: spec §3.4\'s same-depth trial)', () => {
    expect(defaultTop(doc, front)).toBe(16);
    const o = { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8 };
    expect(defaultLegDepth(doc, front, o)).toBe(5 / 16);
    expect(defaultLegDepth(doc, pairOf(doc, 'Front right', 'Back right'), o)).toBe(5 / 16);
    // The next step down from 3/8" is where the trial clears: at 3/8" (and the old rule's 1/2") a bore from the adjacent
    // face at the same depth meets one of these (the lean carries the world-level bores off the leg's centre line).
  });

  it('the front apron at the defaults: 2 rows per end, each leg 2 rows, in-wood depth 1, every row fault-free', () => {
    const p = planOf(doc, front);
    expect([p.apron.name, p.apron.posture, p.apron.rotation, p.apron.grain, p.container, p.stagger]).toEqual(['Apron', 'on-edge', 0, 'length', null, 0]);
    expect(p.apron.angleCuts).toHaveLength(2);
    expect(p.apron.holes).toHaveLength(4);
    expect(p.apron.holes.map((r) => [r.count, r.face, r.from])).toEqual([[1, 'length', 'min'], [1, 'length', 'min'], [1, 'length', 'max'], [1, 'length', 'max']]);
    for (const r of p.apron.holes) {
      expect(cutEntry(p.apron, holeInstances(p.apron, r)[0]!)).not.toBeNull();
      expect(Math.abs(inWood(p.apron, r) - 1)).toBeLessThanOrEqual(1e-9);
      expect(holeFaults(p.apron, r)).toEqual([]);
      expect(Object.keys(r)).not.toContain('tiltAlong');
    }
    // Stations: 3/4" and 2-1/4" down from the top (world Y 15.25 and 13.75), on the apron's centre plane.
    expect(p.legs).toHaveLength(2);
    const before = new Map(worldParts(doc).map((b) => [b.id, b.holes.length]));
    for (const l of p.legs) {
      expect(l.holes.length - before.get(l.id)!).toBe(2);
      const leg = worldParts(doc).find((b) => b.id === l.id)!;
      for (const r of l.holes) {
        expect(r.depth).toBe(D.legDepth);
        expect(holeFaults({ ...leg, holes: l.holes }, r, { camPairs: false })).toEqual([]);
      }
    }
    const after = applyPlan(doc, p);
    const flat = flatDocument(after);
    expect(dowelJoints(flat)).toHaveLength(2);
    expect(violations(after)).toEqual([]);
  });

  it('the material is the legs\' when they share one', () => {
    expect(planOf(doc, front).apron.material).toBe(worldParts(doc)[0]!.material);
  });

  it('the link: the front apron\'s leg rows appear on Back left and Back right, and the notes name them', () => {
    const p = planOf(doc, front);
    expect(p.notes).toEqual([apronLinkNote('Back left'), apronLinkNote('Back right')]);
    expect(holeCounts(applyPlan(doc, p))).toEqual({ 'Front right': 2, 'Front left': 2, 'Back left': 2, 'Back right': 2 });
  });

  it('all four aprons at the defaults (Review Focus 1): reuse, the corners clear, 8 dowel joints, the check clean', () => {
    let d = add(doc, 'Front right', 'Front left');
    // The back apron REUSES the rows the link gave Back left and Back right.
    const back = planOf(d, pairOf(d, 'Back left', 'Back right'));
    expect([back.apron.name, back.stagger, back.notes]).toEqual(['Apron (1)', 0, []]);
    d = applyPlan(d, back);
    expect(holeCounts(d)).toEqual({ 'Front right': 2, 'Front left': 2, 'Back left': 2, 'Back right': 2 });
    // The side aprons: the corners clear at defaultLegDepth with NO stagger (PINNED: both centred, stagger 0).
    const right = planOf(d, pairOf(d, 'Front right', 'Back right'));
    expect([right.apron.rotation, right.stagger]).toEqual([90, 0]);
    d = applyPlan(d, right);
    const left = planOf(d, pairOf(d, 'Front left', 'Back left'));
    expect([left.stagger, left.notes]).toEqual([0, []]);
    d = applyPlan(d, left);
    expect(holeCounts(d)).toEqual({ 'Front right': 4, 'Front left': 4, 'Back left': 4, 'Back right': 4 });
    const aprons = worldParts(d).filter((b) => b.name.startsWith('Apron'));
    expect(aprons).toHaveLength(4);
    // Every apron bore is square (turned 0 or 90 alike): no tilt key.
    for (const r of aprons.flatMap((b) => b.holes)) expect(['tiltAlong', 'tiltAcross'].filter((x) => x in r)).toEqual([]);
    expect(allClear(d)).toBe(true);
    expect(dowelJoints(flatDocument(d))).toHaveLength(8);
    expect(violations(d)).toEqual([]);
  });

  it('a typed Depth in leg of 1" for the side apron with the front apron present: the stagger moves the stations (PINNED 1/4" up), fault-free', () => {
    const d = add(doc, 'Front right', 'Front left');
    const p = planOf(d, pairOf(d, 'Front right', 'Back right'), { ...D, legDepth: 1 });
    expect(p.stagger).toBe(1 / 4);
    expect(allClear(applyPlan(d, p))).toBe(true);
  });

  it('every shift meets (both aprons 1" into the leg): the leg-fault sentence', () => {
    const d = add(doc, 'Front right', 'Front left', { ...D, legDepth: 1 });
    expect(apronPlan(d, pairOf(d, 'Front right', 'Back right'), { ...D, legDepth: 1 }))
      .toBe(apronLegBoreFaulted('Front right', 'meet another hole'));
  });

  it('the same pair again at the same top: taken, naming the first apron', () => {
    const d = add(doc, 'Front right', 'Front left');
    expect(apronPlan(d, pairOf(d, 'Front right', 'Front left'), D)).toBe(apronTaken('Apron'));
  });

  it('4 dowels of 3/8" in a 1" wide apron: too few', () => {
    expect(apronPlan(doc, front, { ...D, top: 12, width: 1, dowels: 4 })).toBe(APRON_TOO_FEW);
    // Exactly d from each face fits: 2 dowels of 3/8 in 1-1/2", one shift only (0).
    expect(planOf(doc, front, { ...D, top: 12, width: 1.5 }).stagger).toBe(0);
  });

  it('a leg bore past the part: the leg-fault sentence with its words, naming the min end\'s leg', () => {
    const r = apronPlan(doc, front, { ...D, legDepth: 3 });
    expect(r).toMatch(/^Front left's dowel holes would .* — choose a different height, or smaller dowels\.$/);
    expect(r).not.toBe(apronLegBoreFaulted('Front left', 'meet another hole'));
  });

  it('not positive, checked first', () => {
    for (const bad of [{ width: 0 }, { thickness: -1 }, { top: Number.NaN }, { diameter: 0 }, { legDepth: 0 }, { apronDepth: Infinity },
      { dowels: 0 }, { dowels: 1.5 }]) {
      expect(apronPlan(doc, front, { ...D, top: 99, ...bad })).toBe(APRON_SIZE_POSITIVE);
    }
  });

  it('the frame\'s refusals pass through', () => {
    expect(apronPlan(doc, front, { ...D, top: 16.01 })).toBe(apronOutOfReach('Front right'));
  });

  it('a kept offset and stagger: used as given', () => {
    const p = planOf(doc, front);
    const k = apronPlan(doc, front, D, { offset: 0.1, stagger: 1 / 8 });
    if (typeof k === 'string') throw new Error(k);
    expect(k.stagger).toBe(1 / 8);
    expect(Math.abs(k.apron.position[2] - (p.apron.position[2] + 0.1))).toBeLessThanOrEqual(1e-12);
  });
});

/** Two unleaned upright 1.5" posts, axes 12" apart along X (Review Focus 3). */
const post = (id: string, name: string, x: number, o: Partial<Board> = {}) =>
  createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, -0.75], ...o });
const postsDoc = () => migrateDocument({ ...createDocument('Posts'), boards: [post('a', 'Post A', -6), post('b', 'Post B', 6)] });

describe('apronPlan between unleaned posts (Review Focus 3)', () => {
  it('square ends, square leg bores (no tilt key), the apron bores\' stored depth the Depth in apron exactly; the check clean', () => {
    const doc = postsDoc();
    const p = planOf(doc, ['a', 'b'], { ...D, top: 20 });
    expect(p.apron.angleCuts).toEqual([]);
    for (const r of p.apron.holes) expect(r.depth).toBe(1);
    for (const l of p.legs) for (const r of l.holes) {
      expect(Object.keys(r)).not.toContain('tiltAlong');
      expect(Object.keys(r)).not.toContain('tiltAcross');
      expect(r.depth).toBe(D.legDepth);
    }
    const after = applyPlan(doc, p);
    expect(dowelJoints(flatDocument(after))).toHaveLength(2);
    expect(violations(after)).toEqual([]);
  });

  it('a different bore already on a dowel\'s line (a 1/2" one where the 3/8" goes): different holes', () => {
    const doc = postsDoc();
    const half = applyPlan(doc, planOf(doc, ['a', 'b'], { ...D, top: 20, diameter: 0.5 }));
    const bored = { ...half, boards: half.boards.filter((b) => !b.name.startsWith('Apron')) };
    const line = { p: [0, 19.25, 0] as V3, u: [1, 0, 0] as V3 };
    expect(worldParts(bored).find((b) => b.id === 'a')!.holes.some((r) => boreAlongAxis(worldParts(bored)[0]!, r, line))).toBe(true);
    expect(apronPlan(bored, ['a', 'b'], { ...D, top: 20 })).toBe(apronDifferentHoles('Post A'));
  });

  it('a very deep Depth in apron on a short apron: the apron\'s own bores meet, the fault sentence naming the apron (ruling C2)', () => {
    // Axes 4" apart: a 2-1/2" apron, its two ends' bores 1-1/2" deep each overlap in the middle; the legs' bores are clear.
    const doc = migrateDocument({ ...createDocument('Posts'), boards: [post('a', 'Post A', -2), post('b', 'Post B', 2)] });
    expect(typeof apronPlan(doc, ['a', 'b'], { ...D, top: 20, apronDepth: 1 })).toBe('object');
    expect(apronPlan(doc, ['a', 'b'], { ...D, top: 20, apronDepth: 1.5 })).toBe(apronBoreFaulted('Apron', 'meet another hole'));
  });

  it('legs that do not share a material: the project default', () => {
    const doc = migrateDocument({ ...createDocument('Posts'), boards: [post('a', 'Post A', -6, { material: 'walnut' }), post('b', 'Post B', 6)] });
    expect(planOf(doc, ['a', 'b'], { ...D, top: 20 }).apron.material).toBe(createBoard().material);
  });

  it('the name is unique among the legs\' container\'s siblings (inv 8)', () => {
    const doc = migrateDocument({ ...createDocument('Posts'), boards: [post('a', 'Post A', -6), post('b', 'Post B', 6),
      createBoard({ id: 'x', name: 'Apron', position: [0, 0, 20] })] });
    expect(planOf(doc, ['a', 'b'], { ...D, top: 20 }).apron.name).toBe('Apron (1)');
  });
});

describe('apronPlan: the legs\' checks (the stretchers\' legRefusal), in order', () => {
  const turned = (c: number): Partial<Board> => {
    const x = slopeOf(12);
    const z = slopeOf(8);
    return { lean: { x: c < 0 ? -x : x, z, face: chooseFace(createBoard({ posture: 'upright' }), x, z) } };
  };

  it('a turned leg first: before the container refusal', () => {
    const d: Definition = { id: 'd', boards: [post('b', 'Post B', 0)], instances: [], hardware: [] };
    const two = migrateDocument({ ...createDocument('Two'), boards: [post('a', 'Post A', -6, turned(-6))],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [6, 0, 0], rotation: 0 }], definitions: [d] });
    expect(apronPlan(two, ['a', 'i/b'], { ...D, top: 20 })).toBe(apronTurnedLeg('Post A'));
  });

  it('legs in two assemblies: the container sentence', () => {
    const d: Definition = { id: 'd', boards: [post('b', 'Post B', 0)], instances: [], hardware: [] };
    const i: Instance = { id: 'i', name: 'Frame', definition: 'd', position: [6, 0, 0], rotation: 0 };
    const doc = migrateDocument({ ...createDocument('Two'), boards: [post('a', 'Post A', -6)], instances: [i], definitions: [d] });
    expect(apronPlan(doc, ['a', 'i/b'], { ...D, top: 20 })).toBe(APRON_CONTAINERS);
  });

  it('a leg inside a mirrored copy: the apron\'s mirrored-copy sentence (a plain copy plans)', () => {
    const d: Definition = { id: 'd', boards: [post('a', 'Post A', -6), post('b', 'Post B', 6)], instances: [], hardware: [] };
    const mk = (mirrored: boolean): SloydDocument => migrateDocument({ ...createDocument('Mirror'), definitions: [d],
      instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [0, 0, 0], rotation: 0, ...(mirrored ? { mirrored: true } : {}) }] });
    const plain = planOf(mk(false), ['i/a', 'i/b'], { ...D, top: 20 });
    expect(plain.container).toBe('i');
    const doc = mk(true);
    expect(apronPlan(doc, ['i/a', 'i/b'], { ...D, top: 20 })).toBe(apronMirrored(displayNames(doc).get('i/a')!));
  });
});

describe('apronPlan: a leg bore past the tilt bound', () => {
  it('legs splayed 46° in the apron\'s plane: the steep sentence, naming the leg (44° plans)', () => {
    const mk = (deg: number) => {
      const x = slopeOf(deg);
      const leg = (id: string, name: string, c: number, sx: number) => createBoard({ id, name, posture: 'upright', length: 30, width: 1.5,
        thickness: 1.5, position: [c - 0.75, 0, -0.75], lean: { x: sx, z: 0, face: chooseFace(createBoard({ posture: 'upright' }), sx, 0) } });
      return { ...createDocument('Splay'), boards: [leg('a', 'A', -20, -x), leg('b', 'B', 20, x)] } as SloydDocument;
    };
    expect(typeof apronPlan(mk(44), ['a', 'b'], { ...D, top: 22 })).toBe('object');
    expect(apronPlan(mk(46), ['a', 'b'], { ...D, top: 22 })).toBe(apronTooSteep('A'));
  });
});

describe('apronPlan in a metric project (Review Focus 2)', () => {
  const doc: SloydDocument = { ...squareStoolDocument(), units: MM };
  const front = pairOf(doc, 'Front right', 'Front left');
  const wholeMm = (v: number) => Math.abs(v * 25.4 - Math.round(v * 25.4)) <= 1e-9;

  it('Top\'s default on the 1 mm grid (406 mm under the 16" tops); Depth in leg in whole mm (9); the bores\' depths in whole mm', () => {
    const top = defaultTop(doc, front);
    expect(top).toBe(406 / 25.4);
    const o = { top, width: 75 / 25.4, thickness: 19 / 25.4, dowels: 2, diameter: 10 / 25.4 };
    const legDepth = defaultLegDepth(doc, front, o);
    expect(wholeMm(legDepth)).toBe(true);
    expect(legDepth).toBe(9 / 25.4); // PINNED: 9 mm (10 mm dowels in the stool's 38.1 mm legs)
    expect(legDepth).toBe(Math.round(legDepth * 25.4) / 25.4);
    const p = planOf(doc, front, { ...o, legDepth, apronDepth: 25 / 25.4 });
    for (const l of p.legs) for (const r of l.holes) expect(wholeMm(r.depth as number)).toBe(true);
    for (const r of p.apron.holes) expect(Math.abs(inWood(p.apron, r) - 25 / 25.4)).toBeLessThanOrEqual(1e-9);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// The finder and the re-fit (Task 6; spec §6.2–§6.4).

const apronsOf = (doc: SloydDocument) => worldParts(doc).filter((b) => b.name.startsWith('Apron'));
const apronNamed = (doc: SloydDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
const found = (doc: SloydDocument, apron: Board) => apronOf(worldParts(doc), apron);

function refitOf(doc: SloydDocument, apronId: string): ApronRefitPlan {
  const p = apronRefitPlan(doc, apronId);
  if (typeof p === 'string') throw new Error(p);
  return p;
}

/** The re-fit applied by hand (Task 7's store does this): every apron's patch and every leg's holes in ONE `mapWorld`. */
function applyRefit(doc: SloydDocument, p: ApronRefitPlan): SloydDocument {
  return mapWorld(doc, (w) => w.map((b) => {
    const a = p.aprons.find((e) => e.id === b.id);
    const l = p.legs.find((e) => e.id === b.id);
    return a || l ? { ...b, ...(a ? a.patch : {}), ...(l ? { holes: l.holes } : {}) } : b;
  }));
}

/** World part `name` moved by `d`. */
const moved = (doc: SloydDocument, name: string, d: V3): SloydDocument => {
  const id = apronNamed(doc, name).id;
  return mapWorld(doc, (w) => w.map((b) => (b.id === id ? { ...b, position: [b.position[0] + d[0], b.position[1] + d[1], b.position[2] + d[2]] as V3 } : b)));
};

/** A lean edit then Level the ends, as the store does them (stretchers.test's `releaned`): the world slope of `name` set (the
 *  Shape carries it to its mate), then every user levelled from its own plan. */
function releaned(doc: SloydDocument, name: string, slope: { x?: number; z?: number }): SloydDocument {
  const leg = apronNamed(doc, name);
  const one = mapWorld(doc, (w) => w.map((b) => (b.id === leg.id ? { ...b, lean: { ...b.lean!, ...slope } } : b)));
  const users = worldParts(one).filter((b) => b.shape === leg.shape);
  const plans = new Map(users.map((u) => {
    const q = levelPlan(u, one.units);
    if (typeof q === 'string') throw new Error(q);
    return [u.id, q] as const;
  }));
  return mapWorld(one, (w) => w.map((x) => {
    const q = plans.get(x.id);
    if (!q) return x;
    return x.id === leg.id ? { ...x, length: q.length, position: q.position, angleCuts: q.angleCuts, holes: q.holes } : { ...x, position: q.position };
  }));
}

/** The square stool with all four aprons at the defaults (Review Focus 1): front, back, right side, left side. */
function fourAprons(): SloydDocument {
  let d = add(squareStoolDocument(), 'Front right', 'Front left');
  d = add(d, 'Back left', 'Back right');
  d = add(d, 'Front right', 'Back right');
  return add(d, 'Front left', 'Back left');
}

/** Every id a re-fit must keep: each part's angle-cut and hole ids, in order. */
const idsOf = (doc: SloydDocument) => worldParts(doc).map((b) => [b.id, b.angleCuts.map((c) => c.id), b.holes.map((r) => r.id)]);

/** The signed distance of `apron`'s centre plane from its legs' axis plane at its mid-height (independent of the code). */
function offsetOf(apron: Board, legs: readonly [Board, Board]): number {
  const e = boardExtents(apron);
  const c = apron.rotation === 0 ? 2 : 0;
  const ym = apron.position[1] + e[1] / 2;
  const mid = (axisPoint(legs[0], ym)[c] + axisPoint(legs[1], ym)[c]) / 2;
  return apron.position[c] + e[c] / 2 - mid;
}

/** Two posts and one apron at Top 20, stagger 1/8" (kept from Add's `keep`), so a kept stagger is not trivially 0. */
function postsWithApron(): SloydDocument {
  const doc = postsDoc();
  const p = apronPlan(doc, ['a', 'b'], { ...D, top: 20 }, { offset: 0, stagger: 1 / 8 });
  if (typeof p === 'string') throw new Error(p);
  return applyPlan(doc, p);
}

/** The front and back aprons (`Apron`, `Apron (1)`) linked as the store's Link does it: ONE Shape from the front's shared
 *  fields, the back adopting them, each keeping its own position and turn. */
function linkedAprons(doc: SloydDocument): SloydDocument {
  const [f, b] = ['Apron', 'Apron (1)'].map((n) => doc.boards.find((x) => x.name === n) as Board) as [Board, Board];
  const shape = { id: 'sh-apron', ...sharedOf(f) };
  const own = (x: Board): ShapedBoard => ({ id: x.id, name: x.name, position: x.position, rotation: x.rotation, shape: shape.id });
  return { ...doc, shapes: [...doc.shapes, shape], boards: doc.boards.map((x) => (x === f || x === b ? own(x as Board) : x)) };
}

/** Deep-freezes `x` (every nested object and array), so a write anywhere throws. */
function deepFreeze<T>(x: T): T {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x as object)) deepFreeze(v);
  }
  return x;
}

describe('apronOf: finding an apron\'s legs (spec §6.2)', () => {
  it('a fitted apron: seated, its legs min end first, its dowels read back from its rows', () => {
    const d = fourAprons();
    const front = apronNamed(d, 'Apron');
    const f = found(d, front)!;
    expect(f).not.toBeNull();
    expect([f.seated, f.legs.map((b) => b.name), f.dowels]).toEqual([true, ['Front left', 'Front right'], 2]);
    expect(f.top).toBe(16);
    for (const [v, want] of [[f.offset, 0], [f.stagger, 0], [f.diameter, 3 / 8], [f.legDepth, 5 / 16], [f.apronDepth, 1]] as const) {
      expect(Math.abs(v - want)).toBeLessThanOrEqual(1e-9);
    }
    const side = found(d, apronNamed(d, 'Apron (2)'))!;
    expect([side.seated, side.legs.map((b) => b.name)]).toEqual([true, ['Front right', 'Back right']]);
  });

  it('a part that is not an apron: null (a leg, a flat part, an apron with its rows removed)', () => {
    const d = fourAprons();
    expect(found(d, apronNamed(d, 'Front right'))).toBeNull();
    const front = apronNamed(d, 'Apron');
    expect(apronOf(worldParts(d), { ...front, posture: 'flat' })).toBeNull();
    expect(apronOf(worldParts(d), { ...front, holes: [] })).toBeNull();
  });

  it('moved 1/4" outward: still found, stale, its offset 1/4" and its stagger read back', () => {
    const d = moved(postsWithApron(), 'Apron', [0, 0, 0.25]);
    const f = found(d, apronNamed(d, 'Apron'))!;
    expect(f.seated).toBe(false);
    expect(f.legs.map((b) => b.name)).toEqual(['Post A', 'Post B']);
    expect(Math.abs(f.offset - 0.25)).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(f.stagger - 1 / 8)).toBeLessThanOrEqual(1e-9);
  });

  it('moved 3" away: null (its bore axes meet no leg)', () => {
    const d = moved(postsWithApron(), 'Apron', [0, 0, 3]);
    expect(found(d, apronNamed(d, 'Apron'))).toBeNull();
    const s = moved(fourAprons(), 'Apron', [0, 0, 3]);
    expect(found(s, apronNamed(s, 'Apron'))).toBeNull();
  });
});

describe('apronPlan: the taken check\'s exception (ruling C5)', () => {
  it('the same pair again refuses taken naming the apron there, unless that apron is excepted (then its rows are reused)', () => {
    const d = postsWithApron();
    const apron = apronNamed(d, 'Apron');
    const o = { ...D, top: 20 };
    expect(apronPlan(d, ['a', 'b'], o, { offset: 0, stagger: 1 / 8 })).toBe(apronTaken('Apron'));
    const p = apronPlan(d, ['a', 'b'], o, { offset: 0, stagger: 1 / 8 }, new Set([apron.id]));
    if (typeof p === 'string') throw new Error(p);
    for (const l of p.legs) expect(l.holes).toEqual(worldParts(d).find((b) => b.id === l.id)!.holes);
  });
});

describe('apronRefitPlan: Fit the apron again (spec §6.3, §6.4)', () => {
  it('on a fitted apron changes nothing (each of the stool\'s four, and the posts\')', () => {
    const d = fourAprons();
    for (const a of apronsOf(d)) expect(applyRefit(d, refitOf(d, a.id))).toEqual(d);
    const q = postsWithApron();
    expect(applyRefit(q, refitOf(q, apronNamed(q, 'Apron').id))).toEqual(q);
  });

  it('the input document is never mutated (deep-frozen: apronPlan and apronRefitPlan both run)', () => {
    const d = deepFreeze(fourAprons());
    const legs = pairOf(d, 'Front right', 'Front left');
    expect(apronPlan(d, legs, D)).toBe(apronTaken('Apron'));
    expect(typeof apronPlan(d, legs, { ...D, top: 12 })).toBe('object');
    for (const a of apronsOf(d)) expect(typeof apronRefitPlan(d, a.id)).toBe('object');
    const stale = deepFreeze(releaned(fourAprons(), 'Front right', { z: slopeOf(10) }));
    expect(typeof apronRefitPlan(stale, apronNamed(stale, 'Apron (2)').id)).toBe('object');
  });

  it('after Front right\'s rake 8 → 10 then Level the ends: all four stale; the front and back no longer square (refused); the sides re-fit together, every id kept', () => {
    // The brief expected the front and back to re-fit (8 joints, the check clean). It does not reproduce: Front right shares
    // its Shape with Back left, not Front left, so at the apron's mid-height (14.5) the front legs' axis points now differ in
    // Z by about 1.5·(tan 10° − tan 8°) ≈ 0.054", far past the run's 1e-6 (stretchers' M-5 re-fit the sides for this reason).
    const d = releaned(fourAprons(), 'Front right', { z: slopeOf(10) });
    const [front, back, right, left] = apronsOf(d) as [Board, Board, Board, Board];
    expect([front.name, back.name, right.name, left.name]).toEqual(['Apron', 'Apron (1)', 'Apron (2)', 'Apron (3)']);
    for (const a of [front, back, right, left]) expect(found(d, a)!.seated).toBe(false);
    expect(apronRefitPlan(d, front.id)).toBe(APRON_NOT_SQUARE);
    expect(apronRefitPlan(d, back.id)).toBe(APRON_NOT_SQUARE);
    const p = refitOf(d, right.id);
    expect(p.aprons.map((e) => e.id)).toEqual([right.id, left.id]);
    expect(refitOf(d, left.id).aprons.map((e) => e.id)).toEqual([left.id, right.id]);
    const next = applyRefit(d, p);
    expect(idsOf(next)).toEqual(idsOf(d));
    for (const a of [right, left]) expect(found(next, apronNamed(next, a.name))!.seated).toBe(true);
    // The sides' 4 joints plus the front's and back's one still-paired end each: 6; only the two stale aprons overlap.
    expect(dowelJoints(flatDocument(next))).toHaveLength(6);
    expect(allClear(next)).toBe(true);
    expect(violations(next).sort()).toEqual([`overlap:Apron,Front right`, `overlap:Apron (1),Back left`].sort());
  });

  it('the rake 8 → 10 on BOTH front legs (so every leg, through the links): front and back re-fit together, then the sides; 8 joints, the check clean, every id kept', () => {
    const d = releaned(releaned(fourAprons(), 'Front right', { z: slopeOf(10) }), 'Front left', { z: slopeOf(10) });
    const [front, back, right, left] = apronsOf(d) as [Board, Board, Board, Board];
    for (const a of [front, back, right, left]) expect(found(d, a)!.seated).toBe(false);
    const p = refitOf(d, front.id);
    expect(p.aprons.map((e) => e.id)).toEqual([front.id, back.id]);
    const one = applyRefit(d, p);
    const q = refitOf(one, right.id);
    expect(q.aprons.map((e) => e.id)).toEqual([right.id, left.id]);
    const next = applyRefit(one, q);
    expect(idsOf(next)).toEqual(idsOf(d));
    for (const a of [front, back, right, left]) expect(found(next, apronNamed(next, a.name))!.seated).toBe(true);
    expect(dowelJoints(flatDocument(next))).toHaveLength(8);
    expect(allClear(next)).toBe(true);
    expect(violations(next)).toEqual([]);
    // Fitted now: Fit again on each changes nothing.
    for (const a of apronsOf(next)) expect(applyRefit(next, refitOf(next, a.id))).toEqual(next);
  });

  it('an apron moved 1/4" outward then re-fitted keeps the offset (1e-9) and its stagger, ids kept, seated again', () => {
    const d = moved(postsWithApron(), 'Apron', [0, 0, 0.25]);
    const apron = apronNamed(d, 'Apron');
    const next = applyRefit(d, refitOf(d, apron.id));
    const a = apronNamed(next, 'Apron');
    const legs = [named(next, 'Post A'), named(next, 'Post B')] as const;
    expect(Math.abs(offsetOf(a, legs) - 0.25)).toBeLessThanOrEqual(1e-9);
    const f = found(next, a)!;
    expect(f.seated).toBe(true);
    expect(Math.abs(f.stagger - 1 / 8)).toBeLessThanOrEqual(1e-9);
    expect(idsOf(next)).toEqual(idsOf(d));
    expect(dowelJoints(flatDocument(next))).toHaveLength(2);
    expect(allClear(next)).toBe(true);
  });

  it('on the linked stool, front and back both moved 1/8" outward: the closure re-fits both, each 1/8" off its axis plane', () => {
    // (1/4" outward on the stool's raked faces is out of reach: the face rectangle narrows; the posts take the 1/4" case.)
    const d0 = fourAprons();
    const far = moved(moved(d0, 'Apron', [0, 0, 0.25]), 'Apron (1)', [0, 0, -0.25]);
    expect(apronRefitPlan(far, apronNamed(far, 'Apron').id)).toBe(apronOutOfReach('Front left'));
    const d = moved(moved(d0, 'Apron', [0, 0, 0.125]), 'Apron (1)', [0, 0, -0.125]);
    for (const a of ['Apron', 'Apron (1)']) expect(found(d, apronNamed(d, a))!.seated).toBe(false);
    const p = refitOf(d, apronNamed(d, 'Apron').id);
    expect(p.aprons.map((e) => e.id)).toEqual([apronNamed(d, 'Apron').id, apronNamed(d, 'Apron (1)').id]);
    const next = applyRefit(d, p);
    expect(Math.abs(offsetOf(apronNamed(next, 'Apron'), [named(next, 'Front left'), named(next, 'Front right')]) - 0.125)).toBeLessThanOrEqual(1e-9);
    expect(Math.abs(offsetOf(apronNamed(next, 'Apron (1)'), [named(next, 'Back left'), named(next, 'Back right')]) + 0.125)).toBeLessThanOrEqual(1e-9);
    expect(idsOf(next)).toEqual(idsOf(d));
    expect(dowelJoints(flatDocument(next))).toHaveLength(8);
    expect(allClear(next)).toBe(true);
    expect(violations(next)).toEqual([]);
  });

  it('a hand-made duplicate leg bore on a stale apron: ambiguous, naming the leg (without it, it plans)', () => {
    const d0 = moved(postsWithApron(), 'Apron', [0, 0, 0.25]);
    const a = named(d0, 'Post A');
    const d = mapWorld(d0, (w) => w.map((b) => (b.id === a.id ? { ...b, holes: [...b.holes, { ...b.holes[0]!, id: 'dup' }] } : b)));
    expect(apronRefitPlan(d, apronNamed(d, 'Apron').id)).toBe(apronAmbiguous('Post A'));
    expect(typeof apronRefitPlan(d0, apronNamed(d0, 'Apron').id)).toBe('object');
  });

  it('the back apron at another top, sharing the front\'s rows: closure, naming both, nothing planned', () => {
    let d = add(squareStoolDocument(), 'Front right', 'Front left');
    d = add(d, 'Back left', 'Back right');
    d = moved(d, 'Apron (1)', [0, -0.25, 0]);
    const [front, back] = apronsOf(d) as [Board, Board];
    expect(found(d, back)!.seated).toBe(false);
    expect(found(d, back)!.top).toBe(15.75);
    expect(apronRefitPlan(d, front.id)).toBe(apronClosureDisagrees([front.name, back.name]));
    expect(apronRefitPlan(d, back.id)).toBe(apronClosureDisagrees([back.name, front.name]));
  });

  it('linked front and back aprons (one Shape) on raked legs: their shared values differ, so the closure refuses, naming both; nothing written', () => {
    // A raked stool's front and back end cuts are compound miters whose `across.from` mirrors (min vs max): two users of ONE
    // Shape can never both be right there. Before this refusal the final `mapWorld` threw (disagreeing edits to the Shape).
    const d = deepFreeze(releaned(releaned(linkedAprons(fourAprons()), 'Front right', { z: slopeOf(10) }), 'Front left', { z: slopeOf(10) }));
    const before = JSON.stringify(d);
    const [front, back] = apronsOf(d) as [Board, Board];
    expect(front.shape).toBe('sh-apron');
    expect(back.shape).toBe('sh-apron');
    expect(apronRefitPlan(d, front.id)).toBe(apronLinkedDisagree([front.name, back.name]));
    expect(apronRefitPlan(d, back.id)).toBe(apronLinkedDisagree([back.name, front.name]));
    expect(JSON.stringify(d)).toBe(before);
  });

  it('linked front and back aprons whose legs no longer lean: they agree, the Shape is written once (the later carries the first\'s shared values), both seated', () => {
    const d0 = linkedAprons(fourAprons());
    const d = mapWorld(d0, (w) => w.map((b) => (b.posture === 'upright' ? { ...b, lean: undefined } : b)));
    const [front, back] = apronsOf(d) as [Board, Board];
    for (const a of [front, back]) expect(found(d, a)!.seated).toBe(false);
    const p = refitOf(d, front.id);
    expect(p.aprons.map((e) => e.id).slice(0, 2)).toEqual([front.id, back.id]);
    expect(Object.keys(p.aprons[1]!.patch).sort()).toEqual(['angleCuts', 'holes', 'length', 'position']);
    const next = applyRefit(d, p);
    for (const a of [front, back]) expect(found(next, apronNamed(next, a.name))!.seated).toBe(true);
    expect(apronNamed(next, 'Apron').shape).toBe('sh-apron');
    expect(apronNamed(next, 'Apron (1)').shape).toBe('sh-apron');
    expect(allClear(next)).toBe(true);
  });

  it('linked front and back aprons in a definition placed at turn 90, both right legs 1/4" outward: both re-fit and seat (the later keeps its full patch)', () => {
    // The re-review's repro: a later member cut down to `position` paired its new world position with the OLD length, and the
    // write-back's `lower` corrects a turned box's corner offset by the new extents, so `Apron (1)` landed ~1.13" off.
    const flat = mapWorld(linkedAprons(fourAprons()), (w) => w.map((b) => (b.posture !== 'upright' ? b
      : { ...b, lean: undefined, ...(b.name.endsWith('right') ? { position: [b.position[0] + Math.sign(b.position[0] + b.width / 2) * 0.25, b.position[1], b.position[2]] as V3 } : {}) })));
    const def: Definition = { id: 'd', boards: flat.boards, instances: [], hardware: [] };
    const d = migrateDocument({ ...flat, boards: [], definitions: [def], instances: [{ id: 'i1', name: 'Stool', definition: 'd', position: [3, 0, 2], rotation: 90 }] });
    const [front, back] = apronsOf(d).filter((a) => a.name === 'Apron' || a.name === 'Apron (1)') as [Board, Board];
    expect(back.shape).toBe(front.shape);
    for (const a of [front, back]) expect(found(d, a)!.seated).toBe(false);
    const p = refitOf(d, front.id);
    expect(p.aprons.map((e) => e.id).slice(0, 2)).toEqual([front.id, back.id]);
    const next = applyRefit(d, p);
    for (const n of ['Apron', 'Apron (1)']) expect(found(next, apronNamed(next, n))!.seated).toBe(true);
    expect(allClear(next)).toBe(true);
    // Fitted now: Fit again changes nothing.
    expect(applyRefit(next, refitOf(next, apronNamed(next, 'Apron').id))).toEqual(next);
  });

  it('a MIRRORED user (the back apron its Shape\'s mirror along its length, as mirrorLinkedPart makes it) on plumb legs moved apart: both re-fit and seat', () => {
    const flat = mapWorld(linkedAprons(fourAprons()), (w) => w.map((b) => (b.posture !== 'upright' ? b
      : { ...b, lean: undefined, ...(b.name.endsWith('right') ? { position: [b.position[0] + Math.sign(b.position[0] + b.width / 2) * 0.25, b.position[1], b.position[2]] as V3 } : {}) })));
    const d = { ...flat, boards: flat.boards.map((b) => (b.name === 'Apron (1)' ? { ...b, mirrored: true as const } : b)) };
    const [front, back] = [apronNamed(d, 'Apron'), apronNamed(d, 'Apron (1)')];
    expect(back.mirrored).toBe(true);
    for (const a of [front, back]) expect(found(d, a)!.seated).toBe(false);
    const p = refitOf(d, front.id);
    expect(p.aprons.map((e) => e.id).slice(0, 2)).toEqual([front.id, back.id]);
    const next = applyRefit(d, p);
    for (const n of ['Apron', 'Apron (1)']) expect(found(next, apronNamed(next, n))!.seated).toBe(true);
    expect(apronNamed(next, 'Apron (1)').mirrored).toBe(true);
    expect(allClear(next)).toBe(true);
    // From the mirrored user first: the same result.
    expect(applyRefit(d, refitOf(d, back.id))).toEqual(next);
  });

  it('fu 700: a stale dowel whose nearest same-diameter bore is a stretcher\'s socket: refused (closure, the apron and the rung named); the socket never moves', () => {
    // A 3/8" rung at 10 between the posts, the apron at Top 20 with 3/8" dowels; Post A's dowel rows then removed by hand, so
    // the min end's dowels are stale and the rung's socket is the only 3/8" bore left in Post A (the nearest pick).
    const posts = postsDoc();
    const sp = stretcherPlan(posts, ['a', 'b'], { height: 10, size: 1, diameter: 3 / 8 });
    if (typeof sp === 'string') throw new Error(sp);
    let d0: SloydDocument = { ...posts, boards: [...posts.boards, sp.rung] };
    for (const e of sp.legs) d0 = mapWorld(d0, (w) => w.map((b) => (b.id === e.id ? { ...b, holes: e.holes } : b)));
    const socket = named(d0, 'Post A').holes[0]!;
    const withApron = add(d0, 'Post A', 'Post B', { ...D, top: 20 });
    const d = deepFreeze(mapWorld(withApron, (w) => w.map((b) => (b.name === 'Post A' ? { ...b, holes: b.holes.filter((r) => r.id === socket.id) } : b))));
    const before = JSON.stringify(d);
    const apron = apronNamed(d, 'Apron');
    expect(named(d, 'Post A').holes).toEqual([socket]);
    expect(found(d, apron)!.seated).toBe(false);
    expect(apronRefitPlan(d, apron.id)).toBe(apronClosureDisagrees(['Apron', 'Stretcher']));
    expect(JSON.stringify(d)).toBe(before);
    // Without the rung (the socket kept, no tenon in it) the same dowel takes that row and the re-fit MOVES it: the
    // refusal above is what keeps the socket where it is.
    const bare = { ...d, boards: d.boards.filter((b) => b.name !== 'Stretcher') };
    const p = refitOf(bare, apron.id);
    const moved = p.legs.find((l) => l.id === named(bare, 'Post A').id)!.holes.find((r) => r.id === socket.id)!;
    expect(moved).not.toEqual(socket);
  });

  it('fu 699: the final rows\' hole-fault backstop: a hand-made bore the moved dowel now meets refuses (the plan alone is clean)', () => {
    // A 1/4" bore down from the apron's top edge, 1 1/4" in from its max end: clear of the max end's top dowel (1" deep) as
    // built. Post B moved 1/2" closer shortens the apron, so the re-fitted dowel reaches 1 1/2" in and meets it. `apronPlan`
    // plans a FRESH apron (no hand-made bore), so only the final rows (the patch keeps every other row) can see it.
    const d0 = postsWithApron();
    const a0 = apronNamed(d0, 'Apron');
    const hand: HoleRow = { id: 'hand', face: 'width', from: 'max', diameter: 0.25, depth: 1, along: 'length', alongFrom: 'min',
      station: a0.length - 1.25, count: 1, pitch: 0, acrossFrom: 'min', inset: a0.thickness / 2 };
    const built = mapWorld(d0, (w) => w.map((b) => (b.id === a0.id ? { ...b, holes: [...b.holes, hand] } : b)));
    const apronB = apronNamed(built, 'Apron');
    expect(holeFaults(apronB, apronB.holes.find((r) => r.id === 'hand')!, { camPairs: false })).toEqual([]);
    expect(found(built, apronB)!.seated).toBe(true);
    const d = mapWorld(built, (w) => w.map((b) => (b.name === 'Post B' ? { ...b, position: [b.position[0] - 0.5, b.position[1], b.position[2]] as V3 } : b)));
    const apron = apronNamed(d, 'Apron');
    expect(found(d, apron)!.seated).toBe(false);
    expect(apronRefitPlan(d, apron.id)).toBe(apronBoreFaulted('Apron', 'meet another hole'));
    // Without the hand-made bore the same re-fit plans.
    const clean = mapWorld(d, (w) => w.map((b) => (b.id === apron.id ? { ...b, holes: b.holes.filter((r) => r.id !== 'hand') } : b)));
    expect(typeof apronRefitPlan(clean, apron.id)).toBe('object');
  });

  it('an apron turned end for end (rotation 180, the same box): would now run the other way', () => {
    const d0 = postsWithApron();
    const apron = apronNamed(d0, 'Apron');
    const d = mapWorld(d0, (w) => w.map((b) => (b.id === apron.id ? { ...b, rotation: 180 as const } : b)));
    const t = apronNamed(d, 'Apron');
    expect(boardExtents(t)).toEqual(boardExtents(apron));
    expect(found(d, t)).not.toBeNull();
    expect(apronRefitPlan(d, t.id)).toBe(apronTurned('Apron'));
  });
});

describe('copy review (fu 681): the reworded sentences, verbatim', () => {
  it('pins each reworded sentence', () => {
    expect(APRON_TOO_FEW).toBe("These dowels don't fit in the apron's width — use fewer or smaller dowels.");
    expect(apronTooSteep('Front right')).toBe("Front right's dowel holes would tilt past 45° — reduce the leg's lean.");
    expect(apronBoreFaulted('Apron', 'meet another hole')).toBe("Apron's dowel holes would meet another hole — use shallower holes, or smaller dowels.");
    expect(apronLegBoreFaulted('Front right', 'meet another hole'))
      .toBe("Front right's dowel holes would meet another hole — choose a different height, or smaller dowels.");
    expect(apronClosureDisagrees(['Apron', 'Apron (1)'])).toBe("Apron, Apron (1) need the linked legs' shared holes in different places.");
    expect(apronTurned('Apron')).toBe('Apron would now run the other way — delete it and add a new one.');
  });
});
