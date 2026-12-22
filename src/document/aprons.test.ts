import { describe, expect, it } from 'vitest';
import type { AngleCut, Board, Definition, HoleRow, Instance, Mortise, RectTenon, ShapedBoard, SloydDocument } from './types';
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
import { worldSolids } from './designCheck';
import { boardHoles } from './holes';
import { worldBodies } from './drawing';
import { fromWorld, toWorld } from './snapPoints';
import { depthAtCross, mirrorAngleCut } from './angleCuts';
import { displayNames, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { growForTenon } from './tenonGrow';
import { holeInstances } from './holes';
import { cutEntry, holeFaults } from './holeFaults';
import { dowelJoints } from './dowelJoints';
import { dowelAgainPlan, removableDowelCount, removeDowelsPlan } from './dowelAgain';
import { DOWEL_AGAIN_APRON } from './dowelText';
import { useStore } from '../store/store';
import { applyRemoveBiscuits } from './biscuits';
import { checkDesign, type DesignLimits } from './designCheck';
import { boreAlongAxis } from './legSockets';
import { squareStoolDocument } from './stoolFixture';
import { mortiseDrawState, mortiseFaults, mortiseShapes } from './mortises';
import { rungLine, stretcherPlan } from './stretchers';
import { STRETCHER_NOT_SQUARE } from './stretcherText';
import {
  apronFrame, apronOf, apronOverlapNotes, apronPlan, apronRefitPlan, defaultLegDepth, defaultTop, type ApronFrame, type ApronOptions, type ApronPlan,
  type ApronRefitPlan, type FoundDowelApron, apronTenonOffset, defaultTenon, defaultTenonLength, mortiseFor, mortiseNullCause, outsideSign, type TenonApronOptions,
  defaultTenonOffset,
} from './aprons';
import { applyApronPlan, linkedTableDocument, pairNamed, STOOL_TENONS, tenonStoolDocument } from './apronTenonsFixture';
import { mortiseFrame, mortisesOf, withMortises } from './mortises';
import { rectTenonCorners, rectTenonsOf } from './rectTenons';
import { mortiseJoints, seatedInMortise } from './mortiseJoints';
import { mm } from './holes';
import {
  APRON_CONTAINERS, APRON_NOT_SQUARE, APRON_SIZE_POSITIVE, APRON_TOO_FEW, apronAmbiguous, apronClosureDisagrees, apronDifferentHoles, apronLinkedDisagree,
  apronBoreFaulted, apronEndTooSteep, apronOverlapNote, apronLegBoreFaulted, apronLinkNote, apronMirrored, apronOutOfReach, apronTaken, apronTooSteep, apronTurned,
  apronTurnedLeg, APRON_TENON_OFFSET_RANGE, APRON_TENON_SIZE_POSITIVE, apronDifferentMortise, apronHaunchUnkept, apronMortiseFaulted, apronMortiseTooSteep, apronMortiseLinkNote,
  apronTenonFaulted, apronAmbiguousMortise, apronLinkedTenons, apronReadout, apronLinkedOutsides, apronLinkedSeated, apronMortiseWords,
} from './apronText';
import { formatLength } from '../units/length';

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

  it('legs not square at that height: at the angle between them (fu 679; it refused before)', () => {
    const nudged = { ...fl, position: [fl.position[0], fl.position[1], fl.position[2] + 0.01] as V3 };
    const f = frameOf(fr, nudged, O, IN);
    expect(f.swing).toBeCloseTo(0.01 / Math.abs(partAxis(fr).p[0] - partAxis(nudged).p[0]), 3);
    // Both legs on one plan point still have no run.
    expect(apronFrame(fr, { ...fr, id: 'x' }, O, IN)).toBe(APRON_NOT_SQUARE);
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
    // All four sides (fu 697): each adjacent face governs on some side by the stool's symmetry, so trying only one of the two
    // (`defaultLegDepth`'s `s` loop cut to 1 or to −1) fails here; the front and right pairs alone pinned only one.
    expect(defaultLegDepth(doc, pairOf(doc, 'Back left', 'Back right'), o)).toBe(5 / 16);
    expect(defaultLegDepth(doc, pairOf(doc, 'Front left', 'Back left'), o)).toBe(5 / 16);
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

  it('fu 696 (the user\'s ruling: keep searching): a LATER shift\'s other refusal tries the next shift, so a further shift plans', () => {
    const d0 = add(doc, 'Front right', 'Front left');
    const pair = pairOf(d0, 'Front right', 'Back right');
    const o = { ...D, legDepth: 1 };
    const up = planOf(d0, pair, o);
    expect(up.stagger).toBe(1 / 4);
    // A foreign 1/4" row on Front right on the line the +1/4" bore would take: that shift now meets a DIFFERENT hole.
    const fr = worldParts(d0).find((b) => b.name === 'Front right')!;
    const planned = up.legs.flatMap((l) => l.holes ?? []).find((r) => !fr.holes.some((x) => x.id === r.id) && r.face !== undefined)!;
    const foreign: HoleRow = { ...planned, id: 'foreign', diameter: 1 / 4, depth: 1 / 2 };
    const d = mapWorld(d0, (ws) => ws.map((b) => (b.id === fr.id ? { ...b, holes: [...b.holes, foreign] } : b)));
    const r = apronPlan(d, pair, o);
    if (typeof r === 'string') throw new Error(r);
    expect(r.stagger).not.toBe(0);
    expect(r.stagger).not.toBe(1 / 4);
    expect(allClear(applyPlan(d, r))).toBe(true);
  });

  it('fu 696: NO shift clears and a later one refuses otherwise: still the first try\'s (meets) sentence', () => {
    const o = { ...D, legDepth: 1 };
    const d0 = add(doc, 'Front right', 'Front left', o);
    const pair = pairOf(d0, 'Front right', 'Back right');
    // The +1/16" shift's Front right bore, planned on the bare stool, put back as a foreign 1/4" row: that shift now refuses
    // with different holes, every other still meets.
    const alone = apronPlan(doc, pairOf(doc, 'Front right', 'Back right'), o, { offset: 0, stagger: 1 / 16 });
    if (typeof alone === 'string') throw new Error(alone);
    expect(alone.stagger).toBe(1 / 16);
    const fr = worldParts(d0).find((b) => b.name === 'Front right')!;
    const bare = worldParts(doc).find((b) => b.name === 'Front right')!;
    const planned = alone.legs.flatMap((l) => l.holes ?? []).find((r) => !bare.holes.some((x) => x.id === r.id))!;
    const d = mapWorld(d0, (ws) => ws.map((b) => (b.id === fr.id ? { ...b, holes: [...b.holes, { ...planned, id: 'foreign', diameter: 1 / 4, depth: 1 / 2 }] } : b)));
    expect(apronPlan(d, pair, o)).toBe(apronLegBoreFaulted('Front right', 'meet another hole'));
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

  it('fu 704: an apron that passes into another part notes it (the design check decides); a clear one notes nothing', () => {
    // The apron (top 20, width 3: world Y 17 to 20; X between the posts' inner faces, -5.25 to 5.25; 3/4" thick about Z 0)
    // and a flat Stretcher 6 × 1 × 3/4 at Y 18 to 18.75, X -3 to 3, Z -1/2 to 1/2: they share 6" along X, 3/4" along Y
    // (the stretcher's thickness) and 3/4" along Z (the apron's): an overlap by every axis.
    const stretcher = createBoard({ id: 's', name: 'Stretcher', posture: 'flat', length: 6, width: 1, thickness: 0.75, position: [-3, 18, -0.5] });
    const doc = migrateDocument({ ...postsDoc(), boards: [...postsDoc().boards, stretcher] });
    const p = planOf(doc, ['a', 'b'], { ...D, top: 20 });
    expect(apronOverlapNotes(applyPlan(doc, p), p.apron.id)).toEqual([apronOverlapNote('Apron', 'Stretcher')]);
    expect(apronOverlapNote('Apron', 'Stretcher')).toBe('Apron runs into Stretcher — move one of them, or undo and add the apron at a different height.');
    const clear = postsDoc();
    const q = planOf(clear, ['a', 'b'], { ...D, top: 20 });
    expect(apronOverlapNotes(applyPlan(clear, q), q.apron.id)).toEqual([]);
    // Moved clear of the apron (below it), the stretcher notes nothing either.
    const below = migrateDocument({ ...postsDoc(), boards: [...postsDoc().boards, { ...stretcher, position: [-3, 10, -0.5] as V3 }] });
    const r = planOf(below, ['a', 'b'], { ...D, top: 20 });
    expect(apronOverlapNotes(applyPlan(below, r), r.apron.id)).toEqual([]);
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
/** A found DOWELLED apron (null when none, thrown when tenoned). */
const dowelFound = (doc: SloydDocument, apron: Board): FoundDowelApron | null => {
  const f = found(doc, apron);
  if (f && f.joint !== 'dowels') throw new Error(`not a dowelled apron: ${apron.name}`);
  return f;
};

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
    if (!a && !l) return b;
    const next = { ...b, ...(a ? a.patch : {}), ...(l ? { holes: l.holes } : {}) };
    return l?.mortises ? withMortises(next, l.mortises) : next;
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
    if (x.id !== leg.id) return { ...x, position: q.position };
    const next = { ...x, length: q.length, position: q.position, angleCuts: q.angleCuts, holes: q.holes };
    return q.mortises ? withMortises(next, q.mortises) : next;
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

describe('Remove dowels on an apron (fu 818)', () => {
  const stool = () => add(squareStoolDocument(), 'Front right', 'Front left');
  const everyId = (d: SloydDocument) => worldParts(d).map((b) => b.id);

  it('the apron alone refuses (its legs are linked to ones not selected); with the legs selected both ends of the joint go', () => {
    const d = stool();
    const apron = apronNamed(d, 'Apron');
    const alone = removeDowelsPlan(d, [apron.id]);
    expect(alone).toMatch(/is linked to .*, which isn't selected/);
    expect(removableDowelCount(d, [apron.id])).toBeNull();
    const plan = removeDowelsPlan(d, everyId(d));
    if (typeof plan === 'string') throw new Error(plan);
    expect(plan.slots).toBe(12); // the apron's 4 rows, plus 2 rows on each of the four legs (a Shape's mates counted, as Remove splines)
    expect(removableDowelCount(d, everyId(d))).toBe(12);
    const after = applyRemoveBiscuits(d, plan);
    expect(apronNamed(after, 'Apron').holes).toHaveLength(0);
    expect(dowelJoints(flatDocument(after))).toHaveLength(0);
    // The legs are linked in pairs (Front right + Back left, Front left + Back right): each Shape's users all lose the rows (inv 45).
    expect(holeCounts(after)).toEqual({ 'Front right': 0, 'Front left': 0, 'Back left': 0, 'Back right': 0 });
    const shapeOf = (doc: SloydDocument) => Object.fromEntries(worldParts(doc).map((b) => [b.name, b.shape]));
    expect(shapeOf(after)).toEqual(shapeOf(d));
    expect(Object.values(shapeOf(d)).filter((x) => x !== undefined).length).toBeGreaterThan(0);
  });

  it('Dowel again on an apron and its leg (no mitered corner) points to Fit (fu 1016 (e))', () => {
    const d = add(postsDoc(), 'Post A', 'Post B', { ...D, top: 20 });
    const ids = [apronNamed(d, 'Apron').id, worldParts(d).find((b) => b.name === 'Post A')!.id];
    expect(dowelAgainPlan(d, ids, { count: null, diameter: null, depth: null })).toBe(DOWEL_AGAIN_APRON);
  });

  it('an apron ALONE succeeds on UNLINKED legs and takes every row of the joint, both halves', () => {
    const d = add(postsDoc(), 'Post A', 'Post B', { ...D, top: 20 });
    const apron = worldParts(d).find((b) => b.name.startsWith('Apron'))!;
    const before = worldParts(d).reduce((n, b) => n + b.holes.length, 0);
    const plan = removeDowelsPlan(d, [apron.id]);
    if (typeof plan === 'string') throw new Error(plan);
    expect(plan.slots).toBe(before);
    const after = applyRemoveBiscuits(d, plan);
    expect(worldParts(after).reduce((n, b) => n + b.holes.length, 0)).toBe(0);
    expect(dowelJoints(flatDocument(after))).toHaveLength(0);
  });

  it('OBSERVED: after Remove dowels the part is no longer an apron, Fit the apron is a no-op (null, document untouched), the checks report it hanging', () => {
    const d = stool();
    const plan = removeDowelsPlan(d, everyId(d));
    if (typeof plan === 'string') throw new Error(plan);
    const after = applyRemoveBiscuits(d, plan);
    const apron = apronNamed(after, 'Apron');
    expect(found(after, apron)).toBeNull();
    useStore.setState({ doc: after, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
    expect(useStore.getState().fitApron(apron.id)).toBeNull();
    expect(useStore.getState().doc).toBe(after);
    expect(useStore.getState().past).toHaveLength(0);
    // Not harmful: the checks SEE the lost joint (inv 39 (d): the dowels held it; without them it hangs).
    expect(violations(d)).toEqual([]);
    expect(violations(after)).toEqual(['hangs:Apron']);
  });
});

describe('apronOf: finding an apron\'s legs (spec §6.2)', () => {
  it('a fitted apron: seated, its legs min end first, its dowels read back from its rows', () => {
    const d = fourAprons();
    const front = apronNamed(d, 'Apron');
    const f = dowelFound(d, front)!;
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
    const f = dowelFound(d, apronNamed(d, 'Apron'))!;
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

  it('after Front right\'s rake 8 → 10 then Level the ends: all four stale; the front and back, now a hair off square, re-fit at that angle (fu 679), then the sides; every id kept', () => {
    // Front right shares its Shape with Back left, not Front left, so at the apron's mid-height (14.5) the front legs' axis points now differ in
    // Z by about 1.5·(tan 10° − tan 8°) ≈ 0.054", far past the run's 1e-6: a diagonal run.
    const d = releaned(fourAprons(), 'Front right', { z: slopeOf(10) });
    const [front, back, right, left] = apronsOf(d) as [Board, Board, Board, Board];
    expect([front.name, back.name, right.name, left.name]).toEqual(['Apron', 'Apron (1)', 'Apron (2)', 'Apron (3)']);
    for (const a of [front, back, right, left]) expect(found(d, a)!.seated).toBe(false);
    const pf = refitOf(d, front.id);
    expect(pf.aprons.map((e) => e.id)).toEqual([front.id, back.id]);
    expect(refitOf(d, back.id).aprons.map((e) => e.id)).toEqual([back.id, front.id]);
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
    const all = applyRefit(next, refitOf(next, front.id));
    expect(idsOf(all)).toEqual(idsOf(d));
    for (const a of [front, back, right, left]) expect(found(all, apronNamed(all, a.name))!.seated).toBe(true);
    expect(Math.abs(apronNamed(all, front.name).swing!)).toBeGreaterThan(1e-3);
    expect(dowelJoints(flatDocument(all))).toHaveLength(8);
    expect(violations(all)).toEqual([]);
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
    const f = dowelFound(next, a)!;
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

  // Code review R5b, the user's ruling 2026-11-23 (was: refused, `apronTurned`): Fit refuses only a run swung to the other world
  // axis (spec §6.4); one that runs the other way along it is fitted in its own direction, through its twin (`halfTurnInPlace`).
  it('an apron turned end for end (rotation 180, the same box): fitted in its own direction — the turn kept, the wood the unturned one\'s', () => {
    // Post B moved 1/2" closer, so the fit has work to do; then the apron as built, and the same apron turned end for end.
    const moved = mapWorld(postsWithApron(), (w) => w.map((b) => (b.name === 'Post B' ? { ...b, position: [b.position[0] - 0.5, b.position[1], b.position[2]] as V3 } : b)));
    const apron = apronNamed(moved, 'Apron');
    const d = mapWorld(moved, (w) => w.map((b) => (b.id === apron.id ? { ...b, rotation: 180 as const } : b)));
    const t = apronNamed(d, 'Apron');
    expect(boardExtents(t)).toEqual(boardExtents(apron));
    expect(found(d, t)).not.toBeNull();
    const fit = (doc: SloydDocument, a: Board) => {
      const p = apronRefitPlan(doc, a.id);
      if (typeof p === 'string') throw new Error(p);
      return { ...a, ...p.aprons.find((x) => x.id === a.id)!.patch };
    };
    const r = (v: number) => Math.round(v * 1e7) / 1e7 + 0;
    const wood = (b: Board) => [worldSolids(b).map((x) => [...x.min, ...x.max].map(r).join(',')).sort(),
      boardHoles(b).flatMap((h) => [h.centre, h.centre.map((c, i) => c + h.bit[i]! * h.depth) as V3])
        .map((q) => toWorld(b, { length: q[0]!, width: q[1]!, thickness: q[2]! }).map(r).join(',')).sort()];
    const turned = fit(d, t);
    expect(turned.rotation).toBe(180);
    expect(wood(turned)).toEqual(wood(fit(moved, apron)));
    // Not vacuous: the fit changed the wood.
    expect(wood(turned)).not.toEqual(wood(t));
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

// ---------------------------------------------------------------------------------------------------------------------
// Mortise-and-tenon aprons (apron tenons spec §4.1, §4.2; Task 8): the tenon branch of Add apron.

describe('apronPlan, the tenon branch (apron tenons spec §4.1)', () => {
  const T = STOOL_TENONS;
  const tplan = (doc: SloydDocument, ids: [string, string], o: TenonApronOptions = T): ApronPlan => {
    const p = apronPlan(doc, ids, o);
    if (typeof p === 'string') throw new Error(p);
    return p;
  };
  const w = (b: Board, p: readonly number[]): V3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  /** Every point of `a` within 1e-9 of a DIFFERENT point of `b` (sets of 4, compared as sets). */
  const sameSet = (a: readonly V3[], b: readonly V3[]) => {
    const used = new Set<number>();
    return a.length === b.length && a.every((p) => {
      const j = b.findIndex((q, i) => !used.has(i) && dist(p, q) <= 1e-9);
      if (j < 0) return false;
      used.add(j);
      return true;
    });
  };
  /** Every (apron, tenon) of `doc` with the leg mortise whose WORLD prism is the tenon's (independent of `mortiseFrame`'s
   *  own conventions only through the corners it returns): the mouth is the tenon's shoulder section, the bottom that moved
   *  `depth` along the tenon's run into the leg. */
  function prisms(doc: SloydDocument) {
    const parts = worldParts(doc);
    return parts.filter((b) => rectTenonsOf(b).length > 0).flatMap((apron) => rectTenonsOf(apron).map((t) => {
      const c = rectTenonCorners(apron, t);
      const mouth = c.slice(0, 4).map((p) => w(apron, p));
      const tip = c.slice(4, 8).map((p) => w(apron, p));
      const run = [tip[0]![0] - mouth[0]![0], tip[0]![1] - mouth[0]![1], tip[0]![2] - mouth[0]![2]];
      const n = Math.hypot(run[0]!, run[1]!, run[2]!);
      const hits = parts.flatMap((leg) => mortisesOf(leg).map((m) => ({ leg, m }))).filter(({ leg, m }) => {
        const fr = mortiseFrame(leg, m);
        const bottom = mouth.map((p): V3 => [p[0] + (m.depth! * run[0]!) / n, p[1] + (m.depth! * run[1]!) / n, p[2] + (m.depth! * run[2]!) / n]);
        return sameSet(fr.mouth.map((p) => w(leg, p)), mouth) && sameSet(fr.bottom.map((p) => w(leg, p)), bottom);
      });
      return { apron, t, hits };
    }));
  }

  it('the stored length grows by both tenon lengths and each end miter moves out by its length: the shoulder planes lie on the legs\' entry faces (1e-9)', () => {
    const doc = squareStoolDocument();
    const ids = pairNamed(doc, 'Front right', 'Front left');
    const [a, b] = ids.map((id) => worldParts(doc).find((x) => x.id === id)!) as [Board, Board];
    const f = frameOf(a, b, { top: T.top, width: T.width, thickness: T.thickness, offset: 0 });
    const p = tplan(doc, ids);
    expect(Math.abs(p.apron.length - (f.length + 2 * T.tenonLength))).toBeLessThanOrEqual(1e-12);
    expect(Math.abs(p.apron.position[0] - (f.position[0] - T.tenonLength))).toBeLessThanOrEqual(1e-12);
    expect([p.apron.position[1], p.apron.position[2]]).toEqual([f.position[1], f.position[2]]);
    // The end miters are the frame's, unchanged: their points are depths from their own end, so they move out with it.
    expect(p.apron.angleCuts.map(({ id: _i, ...c }) => c)).toEqual(f.angleCuts.map(({ id: _i, ...c }) => c));
    expect(p.apron.holes).toEqual([]);
    expect(p.stagger).toBe(0);
    const ym = T.top - T.width / 2;
    for (const t of rectTenonsOf(p.apron)) {
      const i = t.end === 'min' ? 0 : 1;
      const leg = [a, b][f.legOf[i]]!;
      const other = [a, b][f.legOf[1 - i]]!;
      const c = rectTenonCorners(p.apron, t);
      // The shoulder's section corners and the stock's outer corners on the shoulder: ON the face plane.
      for (const q of [...c.slice(0, 4), ...c.slice(8, 12)]) expect(Math.abs(entryPlaneDistance(leg, other, ym, w(p.apron, q)))).toBeLessThanOrEqual(1e-9);
      // The tip: inside the leg, never on the face.
      for (const q of c.slice(4, 8)) expect(entryPlaneDistance(leg, other, ym, w(p.apron, q))).toBeLessThan(-0.4);
    }
  });

  it('mortiseFor round-trips: each of the 8 stool joints\' mortise, in the world, IS the planned prism (8 corners, 1e-9)', () => {
    const all = prisms(tenonStoolDocument());
    expect(all).toHaveLength(8);
    for (const x of all) expect(x.hits.map((h) => h.m.id), `${x.apron.name} ${x.t.end}`).toHaveLength(1);
    // The front apron's leg mortises are twisted and tilted (the legs rake and splay); the keys are present.
    const fr = worldParts(tenonStoolDocument()).find((b) => b.name === 'Front right')!;
    for (const m of mortisesOf(fr)) expect(['tiltAlong', 'tiltAcross', 'twist'].every((k) => k in m)).toBe(true);
  });

  it('mortiseFor directly: an unleaned post\'s mortise for a world-X tenon stores no tilt and no twist, its prism the tenon\'s', () => {
    const doc = postsDoc();
    const a = worldParts(doc).find((b) => b.id === 'a')!;
    const m = mortiseFor(a, { face: rungEntryOf(a, [1, 0, 0]).face, from: rungEntryOf(a, [1, 0, 0]).from },
      { centre: [0, 18, 0.125], into: [-1, 0, 0], up: [0, 1, 0], long: 2.25, short: 0.25, depth: 9 / 16 });
    if (m === null) throw new Error('too steep');
    expect(['tiltAlong', 'tiltAcross', 'twist'].filter((k) => k in m)).toEqual([]);
    const fr = mortiseFrame(a, { ...m, id: 'x' });
    const ys = fr.mouth.map((p) => w(a, p)[1]).sort((x, y) => x - y);
    expect(ys.map((y) => Math.abs(y - 18))).toEqual([1.125, 1.125, 1.125, 1.125]);
    expect(fr.mouth.map((p) => w(a, p)[0])).toEqual([-5.25, -5.25, -5.25, -5.25]);
  });

  it('mortiseFor with a haunch: the step in MORTISE_FIELDS order, its side following the world direction; an up/down pair gives opposite sides; a width edge across the face is null', () => {
    const a = worldParts(postsDoc()).find((b) => b.id === 'a')!;
    const entry = { face: rungEntryOf(a, [1, 0, 0]).face, from: rungEntryOf(a, [1, 0, 0]).from };
    const base = { centre: [0, 18, 0.125] as [number, number, number], into: [-1, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], long: 2.25, short: 0.25, depth: 9 / 16 };
    const up = mortiseFor(a, entry, { ...base, haunch: { dir: [0, 1, 0], width: 0.5, depth: 5 / 16 } });
    const down = mortiseFor(a, entry, { ...base, haunch: { dir: [0, -1, 0], width: 0.5, depth: 5 / 16 } });
    if (up === null || down === null) throw new Error('too steep');
    expect(Object.keys(up)).toEqual(['face', 'from', 'along', 'alongFrom', 'station', 'acrossFrom', 'inset', 'long', 'short', 'depth', 'haunchSide', 'haunchLong', 'haunchDepth']);
    expect([up.haunchLong, up.haunchDepth]).toEqual([0.5, 5 / 16]);
    expect(up.haunchSide).not.toBe(down.haunchSide);
    // Without a haunch nothing changes (no haunch key).
    expect(Object.keys(mortiseFor(a, entry, base)!).some((k) => k.startsWith('haunch'))).toBe(false);
    // The width edge across the face (world Z, the post's thickness): no finite twist, so no `width ↔ long` mortise.
    expect(mortiseFor(a, entry, { ...base, up: [0, 0, 1], haunch: { dir: [0, 0, 1], width: 0.5, depth: 5 / 16 } })).toBeNull();
    expect(mortiseFor(a, entry, { ...base, up: [0, 0, 1] })).not.toBeNull();
  });

  // fu 763: the sentence Add apron / Fit picks on a null (`apronHaunchAngle` vs the tilt bound's), which no accepted leg posture
  // is known to reach, read through the ONE `mortiseNullCause` that Mortise to fit shares, on forged world tenons.
  it('mortiseNullCause: a haunch across the face is the haunch; a tilt past the bound is the tilt, haunch or not', () => {
    const a = worldParts(postsDoc()).find((b) => b.id === 'a')!;
    const entry = { face: rungEntryOf(a, [1, 0, 0]).face, from: rungEntryOf(a, [1, 0, 0]).from };
    const base = { centre: [0, 18, 0.125] as [number, number, number], into: [-1, 0, 0] as [number, number, number], up: [0, 0, 1] as [number, number, number], long: 2.25, short: 0.25, depth: 9 / 16 };
    const across = { ...base, haunch: { dir: [0, 0, 1] as [number, number, number], width: 0.5, depth: 5 / 16 } };
    expect(mortiseFor(a, entry, across)).toBeNull();
    expect(mortiseNullCause(a, entry, across)).toBe('haunch');
    expect(mortiseNullCause(a, entry, { ...across, through: true })).toBe('haunch');
    // Past the tilt bound (into the post at 60° off its face normal): null with or without the haunch, so the tilt.
    const steep: [number, number, number] = [-Math.cos(Math.PI / 3), -Math.sin(Math.PI / 3), 0];
    const tilted = { ...base, into: steep, up: [0, 0, 1] as [number, number, number] };
    expect(mortiseFor(a, entry, tilted)).toBeNull();
    expect(mortiseNullCause(a, entry, tilted)).toBe('tilt');
    expect(mortiseFor(a, entry, { ...tilted, haunch: across.haunch })).toBeNull();
    expect(mortiseNullCause(a, entry, { ...tilted, haunch: across.haunch })).toBe('tilt');
  });

  it('each mortise is deeper than its tenon by the clearance: depth === tenonLength + 1/16, exactly', () => {
    const d = tenonStoolDocument();
    const ms = worldParts(d).flatMap((b) => [...mortisesOf(b)]);
    expect(ms).toHaveLength(8); // 2 per leg (each Shape holds 2, seen through both its users)
    for (const m of ms) expect(m.depth).toBe(T.tenonLength + 1 / 16);
  });

  it('the tenon is planned seated: seatedInMortise for all 8; 8 mortise joints; checkDesign clean for the stool with 4 tenoned aprons', () => {
    const d = tenonStoolDocument();
    const all = prisms(d);
    for (const x of all) expect(seatedInMortise(x.apron, x.t, x.hits[0]!.leg, x.hits[0]!.m, d.bandTypes), `${x.apron.name} ${x.t.end}`).toBe(true);
    expect(mortiseJoints(flatDocument(d))).toHaveLength(8);
    expect(violations(d)).toEqual([]);
  });

  it('defaults on the square stool: tenon 1/4", offset 1/8", length 1/2" (PINNED: the exact search; the spec\'s sampled 9/16" is the mortise\'s depth)', () => {
    const doc = squareStoolDocument();
    expect(defaultTenon(0.75, IN)).toBe(1 / 4);
    expect(apronTenonOffset(IN)).toBe(1 / 8);
    const { tenonLength: _l, ...o } = T;
    expect(defaultTenonLength(doc, pairNamed(doc, 'Front right', 'Front left'), o)).toBe(1 / 2);
    expect(defaultTenonLength(doc, pairNamed(doc, 'Front right', 'Back right'), o)).toBe(1 / 2);
    // Centred, 3/8" (its mortise 7/16" deep, the spec's other sample). Out of Add's range: the cap.
    expect(defaultTenonLength(doc, pairNamed(doc, 'Front right', 'Front left'), { ...o, offset: 0 })).toBe(3 / 8);
    expect(defaultTenonLength(doc, pairNamed(doc, 'Front right', 'Front left'), { ...o, offset: 1 / 4 })).toBe(1.25);
    // Against reality: one step past the default, the side apron's mortise meets the front's.
    const d = applyApronPlan(doc, tplan(doc, pairNamed(doc, 'Front right', 'Front left'), { ...T, tenonLength: 9 / 16 }));
    expect(apronPlan(d, pairNamed(d, 'Front right', 'Back right'), { ...T, tenonLength: 9 / 16 }))
      .toBe(apronMortiseFaulted('Front right', 'meet another mortise'));
  });

  it('on unleaned posts: square ends, the mortises store no tilt or twist keys, seated, the check clean', () => {
    const doc = postsDoc();
    const p = tplan(doc, ['a', 'b'], { ...T, top: 20 });
    expect(p.apron.angleCuts).toEqual([]);
    expect(p.legs.map((l) => l.mortises?.length)).toEqual([1, 1]);
    for (const l of p.legs) for (const m of l.mortises!) expect(['tiltAlong', 'tiltAcross', 'twist'].filter((k) => k in m)).toEqual([]);
    const d = applyApronPlan(doc, p);
    expect(mortiseJoints(flatDocument(d))).toHaveLength(2);
    expect(violations(d)).toEqual([]);
  });

  it('outside is away from the piece\'s middle: on the stool the front apron\'s tenon sits 1/8" toward world +Z (front); between two posts, toward −Z', () => {
    const centreZ = (apron: Board) => {
      const c = rectTenonCorners(apron, rectTenonsOf(apron)[0]!).slice(0, 4).map((p) => w(apron, p));
      return c.reduce((acc, p) => acc + p[2], 0) / 4 - (apron.position[2] + apron.thickness / 2);
    };
    const doc = squareStoolDocument();
    const ids = pairNamed(doc, 'Front right', 'Front left');
    expect(Math.abs(centreZ(tplan(doc, ids).apron) - 1 / 8)).toBeLessThanOrEqual(1e-12);
    const [a, b] = ids.map((id) => worldParts(doc).find((x) => x.id === id)!) as [Board, Board];
    expect(outsideSign(doc, ids, frameOf(a, b, { top: 16, width: 3, thickness: 0.75, offset: 0 }))).toBe(1);
    // The back apron: toward −Z (its own front is the back).
    expect(Math.abs(centreZ(tplan(doc, pairNamed(doc, 'Back left', 'Back right')).apron) + 1 / 8)).toBeLessThanOrEqual(1e-12);
    // Two posts only: the centre plane passes through the middle — the fixed side, −Z for an apron along X.
    const posts = postsDoc();
    expect(Math.abs(centreZ(tplan(posts, ['a', 'b'], { ...T, top: 20 }).apron) + 1 / 8)).toBeLessThanOrEqual(1e-12);
    // Along Z between two posts: the fixed side is +X.
    const zPosts = migrateDocument({ ...createDocument('Z'), boards: [post('a', 'A', 0), { ...post('b', 'B', 0), position: [-0.75, 0, 11.25] }] });
    const pz = tplan(zPosts, ['a', 'b'], { ...T, top: 20 });
    expect(pz.apron.rotation).toBe(90);
    const cx = rectTenonCorners(pz.apron, rectTenonsOf(pz.apron)[0]!).slice(0, 4).map((p) => w(pz.apron, p)).reduce((acc, p) => acc + p[0], 0) / 4;
    expect(Math.abs(cx - (pz.apron.position[0] + 0.375) - 1 / 8)).toBeLessThanOrEqual(1e-12);
  });

  it('metric: tenon 6 mm, offset 3 mm, the length on the 1 mm grid; each mortise the length + 2 mm deep; seated, clean', () => {
    const doc = { ...squareStoolDocument(), units: MM };
    const ids = pairNamed(doc, 'Front right', 'Front left');
    expect(defaultTenon(mm(19), MM)).toBe(mm(6));
    expect(apronTenonOffset(MM)).toBe(mm(3));
    const o = { joint: 'tenons' as const, top: defaultTop(doc, ids), width: mm(75), thickness: mm(19), tenon: mm(6), offset: mm(3) };
    const L = defaultTenonLength(doc, ids, o);
    expect(Math.abs(L * 25.4 - Math.round(L * 25.4))).toBeLessThanOrEqual(1e-9);
    expect(L).toBe(Math.round(L * 25.4) / 25.4);
    const p = tplan(doc, ids, { ...o, tenonLength: L });
    for (const l of p.legs) for (const m of l.mortises!) expect(m.depth).toBe(L + mm(2));
    const d = applyApronPlan(doc, p);
    expect(mortiseJoints(flatDocument(d))).toHaveLength(2);
    expect(violations(d)).toEqual([]);
  });

  it('linked legs: the back apron REUSES the mortises the link gave Back left and Back right (no new mortise, no note); each Shape gains exactly its own', () => {
    const doc = squareStoolDocument();
    const count = (d: SloydDocument) => Object.fromEntries(worldParts(d).filter((b) => b.posture === 'upright').map((b) => [b.name, mortisesOf(b).length]));
    const front = tplan(doc, pairNamed(doc, 'Front right', 'Front left'));
    expect(front.notes).toEqual([apronMortiseLinkNote('Back left'), apronMortiseLinkNote('Back right')]);
    let d = applyApronPlan(doc, front);
    expect(count(d)).toEqual({ 'Front right': 1, 'Front left': 1, 'Back left': 1, 'Back right': 1 });
    const back = tplan(d, pairNamed(d, 'Back left', 'Back right'));
    expect([back.apron.name, back.notes, back.legs.map((l) => 'mortises' in l)]).toEqual(['Apron (1)', [], [false, false]]);
    d = applyApronPlan(d, back);
    expect(count(d)).toEqual({ 'Front right': 1, 'Front left': 1, 'Back left': 1, 'Back right': 1 });
    const right = tplan(d, pairNamed(d, 'Front right', 'Back right'));
    expect(right.notes).toEqual([apronMortiseLinkNote('Front left'), apronMortiseLinkNote('Back left')]);
    d = applyApronPlan(d, right);
    d = applyApronPlan(d, tplan(d, pairNamed(d, 'Front left', 'Back left')));
    expect(count(d)).toEqual({ 'Front right': 2, 'Front left': 2, 'Back left': 2, 'Back right': 2 });
    expect(d.shapes.map((s) => mortisesOf(s).length)).toEqual([2, 2]);
    expect(mortiseJoints(flatDocument(d))).toHaveLength(8);
  });

  it('linked reuse off the fixture\'s coordinates (fix round 1): the stool translated by (0.7, −1.3) and by (0.1, 0.3) gets all four aprons; the back and left REUSE (seatedInMortise), no note, no mortise written; 8 joints', () => {
    const shift = (doc: SloydDocument, dx: number, dz: number): SloydDocument => ({ ...doc,
      boards: doc.boards.map((b) => ({ ...b, position: [b.position[0] + dx, b.position[1], b.position[2] + dz] as Board['position'] })) });
    for (const [dx, dz] of [[0.7, -1.3], [0.1, 0.3]] as const) {
      let d = shift(squareStoolDocument(), dx, dz);
      for (const [a, b, reuses] of [['Front right', 'Front left', false], ['Back left', 'Back right', true], ['Front right', 'Back right', false],
        ['Front left', 'Back left', true]] as const) {
        const p = tplan(d, pairNamed(d, a, b));
        if (reuses) expect([p.notes, p.legs.map((l) => 'mortises' in l)], `${dx},${dz} ${a}-${b}`).toEqual([[], [false, false]]);
        d = applyApronPlan(d, p);
      }
      expect(worldParts(d).filter((x) => x.posture === 'upright').map((x) => mortisesOf(x).length)).toEqual([2, 2, 2, 2]);
      expect(mortiseJoints(flatDocument(d))).toHaveLength(8);
      expect(violations(d)).toEqual([]);
    }
  });

  it('the same pair again at the same top: the mortises are taken, naming the first apron', () => {
    const doc = squareStoolDocument();
    const d = applyApronPlan(doc, tplan(doc, pairNamed(doc, 'Front right', 'Front left')));
    expect(apronPlan(d, pairNamed(d, 'Front right', 'Front left'), T)).toBe(apronTaken('Apron'));
  });

  it('a different mortise on the tenon\'s own face that the plan meets: refused, naming the leg (only when no tenon is seated in it: AT-SD10)', () => {
    const doc = squareStoolDocument();
    const d = applyApronPlan(doc, tplan(doc, pairNamed(doc, 'Front right', 'Front left')));
    // The front apron's tenon is seated in it: never "remove it first" (AT-SD10, the final review's I1 (c)): taken, naming it.
    expect(apronPlan(d, pairNamed(d, 'Front right', 'Front left'), { ...T, top: 15.5 })).toBe(apronTaken('Apron'));
    // The apron deleted, its mortises left behind: nothing is seated in them, so removing one is safe advice.
    const bare = { ...d, boards: d.boards.filter((b) => b.name !== 'Apron') };
    expect(apronPlan(bare, pairNamed(bare, 'Front right', 'Front left'), { ...T, top: 15.5 })).toBe(apronDifferentMortise('Front left'));
  });

  it('a mortise meeting a dowel hole says so', () => {
    const doc = squareStoolDocument();
    const d = add(doc, 'Front right', 'Front left', { ...D, legDepth: 1 });
    expect(apronPlan(d, pairNamed(d, 'Front right', 'Back right'), T)).toBe(apronMortiseFaulted('Front right', 'meet a hole'));
  });

  it('refusals: not positive first; a tenon that leaves no shoulder; an offset out of range', () => {
    const doc = squareStoolDocument();
    const ids = pairNamed(doc, 'Front right', 'Front left');
    for (const bad of [{ tenon: 0 }, { tenonLength: -1 }, { width: Number.NaN }, { top: Infinity }]) {
      expect(apronPlan(doc, ids, { ...T, ...bad })).toBe(APRON_TENON_SIZE_POSITIVE);
    }
    // As thick as the apron, or thicker: no shoulder (checked before the offset).
    expect(apronPlan(doc, ids, { ...T, tenon: 0.75 })).toBe(apronTenonFaulted('Apron', 'leave no shoulder'));
    expect(apronPlan(doc, ids, { ...T, tenon: 1 })).toBe(apronTenonFaulted('Apron', 'leave no shoulder'));
    // No width between the shoulders: 3/4" apron width is exactly the two shoulders.
    expect(apronPlan(doc, ids, { ...T, width: 0.75 })).toBe(apronTenonFaulted('Apron', 'leave no shoulder'));
    // offset < (T − t)/2 = 1/4: 1/4 is out, a hair under is in; below 0 is out.
    expect(apronPlan(doc, ids, { ...T, offset: 1 / 4 })).toBe(APRON_TENON_OFFSET_RANGE);
    expect(apronPlan(doc, ids, { ...T, offset: -1 / 16 })).toBe(APRON_TENON_OFFSET_RANGE);
    expect(apronPlan(doc, ids, { ...T, offset: Number.NaN })).toBe(APRON_TENON_OFFSET_RANGE);
    expect(typeof apronPlan(doc, ids, { ...T, offset: 1 / 4 - 1e-6 })).toBe('object');
    expect(typeof apronPlan(doc, ids, { ...T, offset: 0 })).toBe('object');
    // The frame's refusals pass through.
    expect(apronPlan(doc, ids, { ...T, top: 16.01 })).toBe(apronOutOfReach('Front right'));
  });

  it('a typed length too long: past the leg, the mortise breaks out; into the front apron\'s mortise, it meets another mortise — each naming the leg', () => {
    const doc = squareStoolDocument();
    expect(apronPlan(doc, pairNamed(doc, 'Front right', 'Front left'), { ...T, tenonLength: 1.5 }))
      .toBe(apronMortiseFaulted('Front left', 'break out of the leg'));
    const d = applyApronPlan(doc, tplan(doc, pairNamed(doc, 'Front right', 'Front left')));
    expect(apronPlan(d, pairNamed(d, 'Front right', 'Back right'), { ...T, tenonLength: 3 / 4 }))
      .toBe(apronMortiseFaulted('Front right', 'meet another mortise'));
  });

  it('the dowel branch is unchanged: an explicit joint \'dowels\' plans as the absent key does', () => {
    const doc = squareStoolDocument();
    const ids = pairNamed(doc, 'Front right', 'Front left');
    const strip = (p: ApronPlan) => JSON.stringify({ ...p, apron: { ...p.apron, id: '' } }).replace(/"id_[^"]+"/g, '"id"');
    expect(strip(planOf(doc, ids, { ...D, joint: 'dowels' }))).toBe(strip(planOf(doc, ids)));
  });

  it('the new copy, verbatim', () => {
    expect(apronMortiseFaulted('Front right', 'meet another mortise'))
      .toBe("Front right's mortise would meet another mortise — choose a different height, or a smaller tenon.");
    expect(apronTenonFaulted('Apron', 'leave no shoulder')).toBe("Apron's tenon would leave no shoulder — choose a shorter or smaller tenon.");
    expect(apronDifferentMortise('Front left')).toBe('Front left already has a different mortise there — remove it first.');
    expect(apronMortiseLinkNote('Back left')).toBe('Back left got this mortise too, through its link.');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Linked legs whose aprons' outsides face opposite ways (the final review's I1; Amended (build) AT-SD10).

describe('linked legs whose aprons\' outsides face opposite ways (AT-SD10)', () => {
  const T = STOOL_TENONS;
  const tplanOf = (doc: SloydDocument, ids: [string, string], o: TenonApronOptions): ApronPlan => {
    const p = apronPlan(doc, ids, o);
    if (typeof p === 'string') throw new Error(p);
    return p;
  };
  const ORDER = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front right', 'Back right'], ['Front left', 'Back left']] as const;
  /** The panel's defaults for the pair (`ApronSection`): Top, Tenon, then Offset, then the length at that offset. */
  const defaults = (d: SloydDocument, ids: [string, string]): TenonApronOptions => {
    const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
    const offset = defaultTenonOffset(d, ids, base);
    return { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) };
  };

  it('a plain table, all four legs ONE Shape: every pair defaults to Offset 0 and a 1/2" tenon (5/8" at 1/8"); all four add at the defaults, 8 joints, the check clean', () => {
    let d = linkedTableDocument();
    expect(d.shapes).toHaveLength(1);
    const { offset: _o, tenonLength: _l, ...base } = defaults(d, pairNamed(d, 'Front left', 'Front right'));
    expect(defaultTenonLength(d, pairNamed(d, 'Front left', 'Front right'), { ...base, offset: 1 / 8 })).toBe(5 / 8);
    for (const [a, b] of ORDER) {
      const o = defaults(d, pairNamed(d, a, b));
      expect([o.top, o.tenon, o.offset, o.tenonLength], `${a}-${b}`).toEqual([28, 1 / 4, 0, 1 / 2]);
      d = applyApronPlan(d, tplanOf(d, pairNamed(d, a, b), o));
    }
    expect(mortiseJoints(flatDocument(d))).toHaveLength(8);
    expect(violations(d)).toEqual([]);
  });

  it('the same table UNLINKED keeps the 1/8" default for every pair', () => {
    let d = linkedTableDocument(false);
    for (const [a, b] of ORDER) {
      const o = defaults(d, pairNamed(d, a, b));
      expect(o.offset, `${a}-${b}`).toBe(1 / 8);
      d = applyApronPlan(d, tplanOf(d, pairNamed(d, a, b), o));
    }
    expect(mortiseJoints(flatDocument(d))).toHaveLength(8);
  });

  it('the linked table with a typed Offset 1/8": every pair refuses with the link sentence, naming the leg and its mate; nothing is planned', () => {
    const d = linkedTableDocument();
    const said = ORDER.map(([a, b]) => apronPlan(d, pairNamed(d, a, b), { ...defaults(d, pairNamed(d, a, b)), offset: 1 / 8 }));
    expect(said).toEqual([
      apronLinkedOutsides('Front left', 'Back left'),
      apronLinkedOutsides('Back left', 'Front left'),
      // The sides: the right apron's outside is +X, the left one's (Front left's, through the same faces) −X.
      apronLinkedOutsides('Front right', 'Front left'),
      apronLinkedOutsides('Front left', 'Front right'),
    ]);
    // After the front apron at the default (0), the back at a typed 1/8" still refuses with it.
    const front = applyApronPlan(d, tplanOf(d, pairNamed(d, 'Front left', 'Front right'), defaults(d, pairNamed(d, 'Front left', 'Front right'))));
    expect(apronPlan(front, pairNamed(front, 'Back left', 'Back right'), { ...defaults(front, pairNamed(front, 'Back left', 'Back right')), offset: 1 / 8 }))
      .toBe(apronLinkedOutsides('Back left', 'Front left'));
  });

  it('the diagonally linked square stool keeps the 1/8" default for all four pairs, in the fixture\'s order (its links map outside to outside)', () => {
    let d = squareStoolDocument();
    for (const [a, b] of [['Front right', 'Front left'], ['Back left', 'Back right'], ['Front right', 'Back right'], ['Front left', 'Back left']] as const) {
      const ids = pairNamed(d, a, b);
      const base = { joint: 'tenons' as const, top: 16, width: 3, thickness: 0.75, tenon: 1 / 4 };
      expect(defaultTenonOffset(d, ids, base), `${a}-${b}`).toBe(1 / 8);
      d = applyApronPlan(d, tplanOf(d, ids, T));
    }
    expect(mortiseJoints(flatDocument(d))).toHaveLength(8);
  });

  it('a mortise a link MATE\'s apron is seated in is never "remove it first": the link sentence (the state before this fix, the front apron at 1/8" on linked legs)', () => {
    // The front apron added at 1/8" on the UNLINKED table, then every leg given both its mortises (ids kept) and linked.
    const un = linkedTableDocument(false);
    const one = applyApronPlan(un, tplanOf(un, pairNamed(un, 'Front left', 'Front right'), { ...defaults(un, pairNamed(un, 'Front left', 'Front right')), offset: 1 / 8 }));
    const both = worldParts(one).flatMap((b) => [...mortisesOf(b)]);
    expect(both).toHaveLength(2);
    const plain = one.boards as Board[]; // unlinked: every stored part is a plain Board
    const all: SloydDocument = { ...one, boards: plain.map((b) => (b.posture === 'upright' ? withMortises(b, both) : b)) };
    const d = linkByRole(all, new Map(plain.filter((b) => b.posture === 'upright').map((b) => [b.id, 'leg'])));
    expect(d.shapes).toHaveLength(1);
    expect(mortiseJoints(flatDocument(d))).toHaveLength(2);
    // Back left's face carries Front left's copy, in which the front apron's tenon is seated (through Front left).
    const back = apronPlan(d, pairNamed(d, 'Back left', 'Back right'), { ...defaults(d, pairNamed(d, 'Back left', 'Back right')), offset: 0 });
    expect(back).toBe(apronLinkedSeated('Back left', 'Front left'));
  });

  it('a mortise seated through a mate whose link AGREES about outsides (the diagonal stool, a lower back apron): taken, never the link sentence or "remove it first"', () => {
    const doc = squareStoolDocument();
    const d = applyApronPlan(doc, tplanOf(doc, pairNamed(doc, 'Front right', 'Front left'), T));
    expect(apronPlan(d, pairNamed(d, 'Back left', 'Back right'), { ...T, top: 15.5 })).toBe(apronTaken('Apron'));
  });

  it('the link sentence, verbatim', () => {
    expect(apronLinkedOutsides('Back left', 'Front left'))
      .toBe("Back left is linked to Front left, and their aprons' outsides face opposite ways — use Offset 0, or unlink the legs.");
  });

  it('the seated-through-a-mate sentence, verbatim (fu 716: never "use Offset 0", which a centred mortise does not fix)', () => {
    expect(apronLinkedSeated('Back left', 'Front left'))
      .toBe("Back left is linked to Front left, and the mortise there holds Front left's apron — unlink the legs.");
  });

  it('the mortise fault words, verbatim (fu 716: off-flat covers cuts, joints, curves and bands too, not only the face edge)', () => {
    expect((['size', 'tilt', 'off-flat', 'breaks-out', 'meets'] as const).map((f) => apronMortiseWords(f)).concat(apronMortiseWords('meets', true)))
      .toEqual(['have no size', 'tilt past 45°', "run off the leg's face or into another feature", 'break out of the leg', 'meet another mortise', 'meet a hole']);
  });

  it('the readout at Offset 0 says centred, never "offset 0\" toward …" (fu 716); a non-zero offset keeps its clause', () => {
    const t = { thickness: 0.25, width: 2.25, length: 0.625 };
    const f = { top: 29, joint: 'tenons' as const, side: 'back' as const, tenons: [t, t] as const, through: [false, false] as const, wedged: [false, false] as const };
    expect(apronReadout('Post A', 'Post B', { ...f, tenonOffset: 0 }, IN))
      .toBe('Between Post A and Post B, top at 29" · tenons 1/4" × 2-1/4" × 5/8" at each end, centred');
    expect(apronReadout('Post A', 'Post B', { ...f, tenonOffset: 1 / 8 }, IN))
      .toBe('Between Post A and Post B, top at 29" · tenons 1/4" × 2-1/4" × 5/8" at each end, offset 1/8" toward the back');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Finding a tenoned apron and Fit again (apron tenons spec §4.3; aprons spec §6.2–§6.4, AP-R10, AP-R13, AP-R18).

/** `apronPlan(squareStoolDocument(), Front right + Front left, STOOL_TENONS)` as JSON at 8eed8a94 (before Haunched), ids masked. */
const TODAYS_PLAN = "{\"apron\":{\"id\":\"_\",\"name\":\"Apron\",\"length\":10.747089306575539,\"width\":3,\"thickness\":0.75,\"position\":[-5.3735446532877695,13,4.8358112520535865],\"rotation\":0,\"posture\":\"on-edge\",\"grain\":\"length\",\"material\":\"pine\",\"cuts\":[],\"angleCuts\":[{\"id\":\"_\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.005460003718222417],[3,0.636990860887992]],\"across\":{\"rise\":0.014560009915259778,\"from\":\"min\"}},{\"id\":\"_\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.005460003718222417],[3,0.636990860887992]],\"across\":{\"rise\":0.014560009915259778,\"from\":\"min\"}}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"rectTenons\":[{\"id\":\"_\",\"end\":\"min\",\"length\":0.5,\"width\":2.25,\"widthFrom\":\"min\",\"widthInset\":0.25,\"thickness\":0.25,\"thicknessFrom\":\"min\",\"thicknessInset\":0.125},{\"id\":\"_\",\"end\":\"max\",\"length\":0.5,\"width\":2.25,\"widthFrom\":\"min\",\"widthInset\":0.25,\"thickness\":0.25,\"thicknessFrom\":\"min\",\"thicknessInset\":0.125}]},\"container\":null,\"legs\":[{\"id\":\"_\",\"holes\":[],\"mortises\":[{\"face\":\"width\",\"from\":\"min\",\"along\":\"length\",\"alongFrom\":\"max\",\"station\":1.8464981506438551,\"acrossFrom\":\"max\",\"inset\":0.632681845505207,\"long\":2.25,\"short\":0.25,\"depth\":0.5625,\"tiltAlong\":0.21051028572325678,\"tiltAcross\":0.01456000991525975,\"twist\":-0.14054083470239156,\"id\":\"_\"}]},{\"id\":\"_\",\"holes\":[],\"mortises\":[{\"face\":\"width\",\"from\":\"max\",\"along\":\"length\",\"alongFrom\":\"max\",\"station\":1.8464981506438551,\"acrossFrom\":\"max\",\"inset\":0.632681845505207,\"long\":2.25,\"short\":0.25,\"depth\":0.5625,\"tiltAlong\":0.21051028572325678,\"tiltAcross\":0.01456000991525975,\"twist\":-0.14054083470239156,\"id\":\"_\"}]}],\"notes\":[\"Back left got this mortise too, through its link.\",\"Back right got this mortise too, through its link.\"],\"stagger\":0}";

describe('the tenoned apron: finder and Fit again (apron tenons spec §4.3)', () => {
  /** The stool translated by (dx, dz): every stored part (the reviewer's off-the-fixture coordinates, Task 8). */
  const shifted = (doc: SloydDocument, dx: number, dz: number): SloydDocument => ({ ...doc,
    boards: doc.boards.map((b) => ({ ...b, position: [b.position[0] + dx, b.position[1], b.position[2] + dz] as Board['position'] })) });
  const SHIFTS = [[0, 0], [0.7, -1.3]] as const;
  /** The four-tenoned-apron stool, built on the stool translated by (dx, dz), at the defaults or `o`. */
  const tenonStool = (dx: number, dz: number, o: TenonApronOptions = STOOL_TENONS): SloydDocument => {
    let d = shifted(squareStoolDocument(), dx, dz);
    for (const [a, b] of [['Front right', 'Front left'], ['Back left', 'Back right'], ['Front right', 'Back right'], ['Front left', 'Back left']] as const) {
      d = applyApronPlan(d, tplanOf(d, pairNamed(d, a, b), o));
    }
    return d;
  };
  /** 7/16" tenons: `defaultTenonLength` on the stool raked to 10° (the defaults' 1/2" is the rake-8 stool's, pinned below). */
  const SHORT: TenonApronOptions = { ...STOOL_TENONS, tenonLength: 7 / 16 };
  const reraked = (d: SloydDocument) => releaned(releaned(d, 'Front right', { z: slopeOf(10) }), 'Front left', { z: slopeOf(10) });
  const tplanOf = (doc: SloydDocument, ids: [string, string], o: TenonApronOptions = STOOL_TENONS): ApronPlan => {
    const p = apronPlan(doc, ids, o);
    if (typeof p === 'string') throw new Error(p);
    return p;
  };
  /** Every id a re-fit must keep, with the tenons' and mortises' (in order). */
  const allIds = (doc: SloydDocument) => worldParts(doc).map((b) =>
    [b.id, b.angleCuts.map((c) => c.id), b.holes.map((r) => r.id), rectTenonsOf(b).map((t) => t.id), mortisesOf(b).map((m) => m.id)]);
  const tenonFound = (doc: SloydDocument, apron: Board) => {
    const f = found(doc, apron);
    if (!f || f.joint !== 'tenons') throw new Error(`not a tenoned apron: ${apron.name}`);
    return f;
  };
  const close = (v: number, want: number) => expect(Math.abs(v - want), `${v} vs ${want}`).toBeLessThanOrEqual(1e-9);
  /** Every built tenon's shoulder section IS the mouth of a mortise of another part, corner for corner in the world (1e-9):
   *  tighter than `seatedInMortise`'s `TOUCH` on the centre line. */
  const mouthsExact = (doc: SloydDocument) => {
    const parts = worldParts(doc);
    const wp = (b: Board, q: readonly number[]): V3 => toWorld(b, { length: q[0]!, width: q[1]!, thickness: q[2]! });
    for (const a of parts) {
      for (const t of rectTenonsOf(a)) {
        const sh = rectTenonCorners(a, t).slice(0, 4).map((q) => wp(a, q));
        const hit = parts.some((leg) => leg.id !== a.id && mortisesOf(leg).some((m) => {
          const mouth = mortiseFrame(leg, m).mouth.map((q) => wp(leg, q));
          return sh.every((p) => mouth.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= 1e-9));
        }));
        expect(hit, `${a.name} ${t.end}`).toBe(true);
      }
    }
  };

  it('apronOf finds a tenoned apron, joint \'tenons\': seated, its legs min end first, its tenon read back (and on the translated stool)', () => {
    for (const [dx, dz] of SHIFTS) {
      const d = tenonStool(dx, dz);
      const f = tenonFound(d, apronNamed(d, 'Apron'));
      expect([f.joint, f.seated, f.legs.map((b) => b.name), f.top, f.side]).toEqual(['tenons', true, ['Front left', 'Front right'], 16, 'front']);
      close(f.offset, 0);
      close(f.tenon, 1 / 4);
      close(f.tenonWidth, 3 - 1 / 2 - 1 / 4);
      close(f.tenonLength, 1 / 2);
      close(f.tenonOffset, 1 / 8);
      close(f.clearance[0], 1 / 16);
      close(f.clearance[1], 1 / 16);
      expect(f.tenons.map((t) => t.id)).toEqual(rectTenonsOf(apronNamed(d, 'Apron')).map((t) => t.id));
      const sides = ['Apron (1)', 'Apron (2)', 'Apron (3)'].map((n) => tenonFound(d, apronNamed(d, n)));
      expect(sides.map((s) => [s.seated, s.side, s.legs.map((b) => b.name)])).toEqual([
        [true, 'back', ['Back left', 'Back right']], [true, 'right', ['Front right', 'Back right']], [true, 'left', ['Front left', 'Back left']]]);
    }
    // A dowelled apron reads joint 'dowels'.
    const dw = fourAprons();
    expect(found(dw, apronNamed(dw, 'Apron'))!.joint).toBe('dowels');
  });

  it('mixed ends are not an apron: one end tenoned, the other dowelled (or bare); either kind alone is found', () => {
    const d = tenonStoolDocument();
    const apron = apronNamed(d, 'Apron');
    const tMin = rectTenonsOf(apron).find((t) => t.end === 'min')!;
    // The dowelled front apron's max-end rows: the same section, so they sit on the tenoned apron's max end face as built.
    const dw = fourAprons();
    const maxRows = apronNamed(dw, 'Apron').holes.filter((r) => r.face === 'length' && r.from === 'max');
    expect(maxRows).toHaveLength(2);
    const mixed: Board = { ...apron, rectTenons: [tMin], holes: maxRows };
    expect(apronOf(worldParts(d), mixed)).toBeNull();
    expect(apronOf(worldParts(d), { ...apron, rectTenons: [tMin] })).toBeNull();
    // The controls: both ends tenoned is found (the apron as built).
    expect(apronOf(worldParts(d), apron)!.joint).toBe('tenons');
  });

  it('a fitted apron\'s re-fit changes nothing: each of the four, at the fixture\'s coordinates and translated', () => {
    for (const [dx, dz] of SHIFTS) {
      const d = tenonStool(dx, dz);
      for (const a of apronsOf(d)) {
        const p = refitOf(d, a.id);
        for (const l of p.legs) expect(l.mortises, `${dx},${dz} ${a.name}`).toBeUndefined();
        expect(applyRefit(d, p), `${dx},${dz} ${a.name}`).toEqual(d);
      }
    }
  });

  it('fu 719: re-raking the stool 8 → 10 with the default 1/2" tenons, Fit SHORTENS the tenons to the deepest that clears (was: refused, AT-R11); a second Fit seats the sides', () => {
    // The stool's legs are linked, so re-raking the front two re-rakes all four: the front closure (front and back aprons) is stale.
    // Kept at 1/2", its new mortise meets the side apron's (the first try, unchanged); the search finds 7/16", Add's own default at
    // rake 10 (the deepest that clears).
    for (const [dx, dz] of SHIFTS) {
      const d = deepFreeze(reraked(tenonStool(dx, dz)));
      const before = JSON.stringify(d);
      const [front, back, right, left] = apronsOf(d) as [Board, Board, Board, Board];
      const p = refitOf(d, front.id);
      expect(JSON.stringify(d)).toBe(before);
      expect(p.aprons.map((e) => e.id)).toEqual([front.id, back.id]);
      expect(p.shortened).toBe(7 / 16);
      const one = applyRefit(d, p);
      for (const a of [front, back]) {
        const now = rectTenonsOf(apronNamed(one, a.name));
        expect(now.map((t) => t.id)).toEqual(rectTenonsOf(a).map((t) => t.id));
        expect(now.map((t) => t.length)).toEqual([7 / 16, 7 / 16]);
        // Only the length changed on each tenon.
        expect(now.map((t) => ({ ...t, length: 0 }))).toEqual(rectTenonsOf(a).map((t) => ({ ...t, length: 0 })));
        const f = tenonFound(one, apronNamed(one, a.name));
        expect(f.seated).toBe(true);
        close(f.clearance[0], 1 / 16);
        close(f.clearance[1], 1 / 16);
      }
      // The sides were not in the closure: untouched.
      for (const a of [right, left]) expect(rectTenonsOf(apronNamed(one, a.name))).toEqual(rectTenonsOf(a));
      const next = applyRefit(one, refitOf(one, right.id));
      // The sides' own re-fit clears at their kept 1/2" (the shortened front and back mortises leave them room).
      for (const a of [right, left]) expect(rectTenonsOf(apronNamed(next, a.name))).toEqual(rectTenonsOf(a));
      for (const a of apronsOf(next)) expect(tenonFound(next, a).seated, `${dx},${dz} ${a.name}`).toBe(true);
      expect(mortiseJoints(flatDocument(next))).toHaveLength(8);
      expect(violations(next)).toEqual([]);
      mouthsExact(next);
      expect(allIds(next)).toEqual(allIds(d));
      for (const a of apronsOf(next)) expect(applyRefit(next, refitOf(next, a.id))).toEqual(next);
    }
    // A shorter typed end is kept (never lengthened to the cap): the front apron's first tenon typed 3/8" before the re-rake,
    // with its mortise 7/16" (the 1/16" clearance; the legs are linked, so every tenon seated in that stored mortise is typed).
    const plain = tenonStoolDocument();
    const flat = flatDocument(plain);
    const joints = mortiseJoints(flat);
    const first = rectTenonsOf(apronNamed(plain, 'Apron'))[0]!.id;
    const mid = joints.find((j) => flat.boards[j.tenonPart]!.name === 'Apron' && j.tenon === first)!.mortise;
    const short = new Set(joints.filter((j) => j.mortise === mid).map((j) => `${flat.boards[j.tenonPart]!.id} ${j.tenon}`));
    // Each typed tenon shrinks its apron's end by 1/8" (the shoulder stays: a tenon is built inside the stock).
    let shortened = mapWorld(plain, (w) => w.map((b) => (mortisesOf(b).some((x) => x.id === mid)
      ? withMortises(b, mortisesOf(b).map((x) => (x.id === mid ? { ...x, depth: 7 / 16 } : x))) : b)));
    for (const key of short) {
      const [bid, tid] = key.split(' ') as [string, string];
      const t = rectTenonsOf(worldParts(shortened).find((b) => b.id === bid)!).find((x) => x.id === tid)!;
      const g = growForTenon(shortened, bid, t.end, -1 / 8, (b) => rectTenonsOf(b).map((x) => (x.id === tid ? { ...x, length: 3 / 8 } : x)));
      if (typeof g === 'string') throw new Error(g);
      shortened = g;
    }
    expect(violations(shortened)).toEqual([]);
    expect(mortiseJoints(flatDocument(shortened))).toHaveLength(8);
    const typed = deepFreeze(reraked(shortened));
    const fitted = applyRefit(typed, refitOf(typed, apronNamed(typed, 'Apron').id));
    expect(rectTenonsOf(apronNamed(fitted, 'Apron')).map((t) => t.length)).toEqual([3 / 8, 7 / 16]);
    const bare = reraked(squareStoolDocument());
    const { tenonLength: _l, ...o } = STOOL_TENONS;
    expect(defaultTenonLength(bare, pairNamed(bare, 'Front right', 'Front left'), o)).toBe(7 / 16);
  });

  it('after re-raking both front legs Fit again restores a clean check (7/16" tenons): front and back together, then the sides; ids kept for both tenons and every mortise', () => {
    for (const [dx, dz] of SHIFTS) {
      const d = reraked(tenonStool(dx, dz, SHORT));
      const [front, back, right, left] = apronsOf(d) as [Board, Board, Board, Board];
      for (const a of [front, back, right, left]) expect(tenonFound(d, a).seated, `${dx},${dz} ${a.name}`).toBe(false);
      expect(mortiseJoints(flatDocument(d)).length).toBeLessThan(8);
      const p = refitOf(d, front.id);
      expect(p.aprons.map((e) => e.id)).toEqual([front.id, back.id]);
      expect(p.shortened).toBeUndefined();
      const one = applyRefit(d, p);
      const q = refitOf(one, right.id);
      expect(q.aprons.map((e) => e.id)).toEqual([right.id, left.id]);
      const next = applyRefit(one, q);
      expect(allIds(next)).toEqual(allIds(d));
      for (const a of [front, back, right, left]) expect(tenonFound(next, apronNamed(next, a.name)).seated).toBe(true);
      expect(mortiseJoints(flatDocument(next))).toHaveLength(8);
      expect(violations(next)).toEqual([]);
      mouthsExact(next);
      // The tenons are the stored ones (never re-planned).
      for (const a of [front, back, right, left]) expect(rectTenonsOf(apronNamed(next, a.name))).toEqual(rectTenonsOf(a));
      // Fitted now: Fit again on each changes nothing.
      for (const a of apronsOf(next)) expect(applyRefit(next, refitOf(next, a.id))).toEqual(next);
    }
  });

  it('the clearance is kept as found: a mortise deepened by hand by 1/32" keeps that extra depth after Fit; the other keeps 1/16"', () => {
    for (const [dx, dz] of SHIFTS) {
      const s0 = shifted(squareStoolDocument(), dx, dz);
      const d0 = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14 }));
      const fl = named(d0, 'Front left');
      const deep = mortisesOf(fl)[0]!;
      const deepened = mapWorld(d0, (w) => w.map((b) => (b.id === fl.id
        ? withMortises(b, mortisesOf(b).map((m) => (m.id === deep.id ? { ...m, depth: m.depth! + 1 / 32 } : m))) : b)));
      const f0 = tenonFound(deepened, apronNamed(deepened, 'Apron'));
      expect(f0.seated).toBe(true);
      // Front left is the front apron's MIN end's leg.
      close(f0.clearance[0], 1 / 16 + 1 / 32);
      close(f0.clearance[1], 1 / 16);
      const d = moved(deepened, 'Apron', [0, 0.5, 0]);
      expect(tenonFound(d, apronNamed(d, 'Apron')).seated).toBe(false);
      const next = applyRefit(d, refitOf(d, apronNamed(d, 'Apron').id));
      const ms = worldParts(next).flatMap((b) => mortisesOf(b));
      expect(ms.length).toBe(4);
      for (const m of ms) expect(m.depth, m.id).toBe(m.id === deep.id ? 1 / 2 + 1 / 16 + 1 / 32 : 1 / 2 + 1 / 16);
      const f = tenonFound(next, apronNamed(next, 'Apron'));
      expect(f.seated).toBe(true);
      close(f.clearance[0], 1 / 16 + 1 / 32);
      close(f.clearance[1], 1 / 16);
    }
  });

  it('a closure with a dowelled front apron and a tenoned side apron sharing Front right: no shared feature, so each closure holds one kind; both orders re-fit, clean, ids kept', () => {
    for (const [dx, dz] of SHIFTS) {
      let built = shifted(squareStoolDocument(), dx, dz);
      built = add(built, 'Front right', 'Front left');
      built = add(built, 'Back left', 'Back right');
      built = applyApronPlan(built, tplanOf(built, pairNamed(built, 'Front right', 'Back right')));
      built = applyApronPlan(built, tplanOf(built, pairNamed(built, 'Front left', 'Back left')));
      expect(dowelJoints(flatDocument(built))).toHaveLength(4);
      expect(mortiseJoints(flatDocument(built))).toHaveLength(4);
      expect(violations(built)).toEqual([]);
      const d = releaned(releaned(built, 'Front right', { z: slopeOf(10) }), 'Front left', { z: slopeOf(10) });
      const [front, back, right, left] = apronsOf(d) as [Board, Board, Board, Board];
      expect([front, back, right, left].map((a) => [found(d, a)!.joint, found(d, a)!.seated]))
        .toEqual([['dowels', false], ['dowels', false], ['tenons', false], ['tenons', false]]);
      const pf = refitOf(d, front.id);
      expect(pf.aprons.map((e) => e.id)).toEqual([front.id, back.id]);
      const ps = refitOf(d, right.id);
      expect(ps.aprons.map((e) => e.id)).toEqual([right.id, left.id]);
      const a = applyRefit(applyRefit(d, pf), refitOf(applyRefit(d, pf), right.id));
      const b = applyRefit(applyRefit(d, ps), refitOf(applyRefit(d, ps), front.id));
      for (const next of [a, b]) {
        expect(allIds(next)).toEqual(allIds(d));
        for (const x of [front, back, right, left]) expect(found(next, apronNamed(next, x.name))!.seated).toBe(true);
        expect(dowelJoints(flatDocument(next))).toHaveLength(4);
        expect(mortiseJoints(flatDocument(next))).toHaveLength(4);
        expect(allClear(next)).toBe(true);
        expect(violations(next)).toEqual([]);
      }
      expect(a).toEqual(b);
    }
  });

  it('stale: the apron moved 1/2" up reads the stale line, and Fit again restores it at the moved top, mortises moved in place (ids and depths kept)', () => {
    for (const [dx, dz] of SHIFTS) {
      const s0 = shifted(squareStoolDocument(), dx, dz);
      const d0 = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14 }));
      const d = moved(d0, 'Apron', [0, 0.5, 0]);
      const f = tenonFound(d, apronNamed(d, 'Apron'));
      expect([f.seated, f.top, f.legs.map((b) => b.name)]).toEqual([false, 14.5, ['Front left', 'Front right']]);
      expect(mortiseJoints(flatDocument(d))).toHaveLength(0);
      const p = refitOf(d, apronNamed(d, 'Apron').id);
      expect(p.legs.every((l) => l.mortises !== undefined)).toBe(true);
      const next = applyRefit(d, p);
      const a = apronNamed(next, 'Apron');
      expect(a.position[1] + a.width).toBe(14.5);
      expect(tenonFound(next, a).seated).toBe(true);
      expect(mortiseJoints(flatDocument(next))).toHaveLength(2);
      mouthsExact(next);
      expect(allIds(next)).toEqual(allIds(d));
      // Each mortise (on all four legs, through the links) moved up by exactly the apron's 1/2" in the world.
      for (const leg of ['Front right', 'Front left', 'Back left', 'Back right']) {
        const was = named(d0, leg);
        const now = named(next, leg);
        expect(mortisesOf(now).map((m) => m.depth)).toEqual(mortisesOf(was).map((m) => m.depth));
        for (const [i, m] of mortisesOf(now).entries()) {
          const c0 = toWorld(was, Object.fromEntries((['length', 'width', 'thickness'] as const).map((k, j) => [k, mortiseFrame(was, mortisesOf(was)[i]!).centre[j]!])) as never);
          const c1 = toWorld(now, Object.fromEntries((['length', 'width', 'thickness'] as const).map((k, j) => [k, mortiseFrame(now, m).centre[j]!])) as never);
          close(c1[1] - c0[1], 0.5);
        }
      }
      expect(violations(next)).toEqual([]);
    }
  });

  it('the tenon offset is read back from the stored inset (1/16" and 0, not only the default 1/8")', () => {
    for (const offset of [1 / 16, 0]) {
      const s0 = squareStoolDocument();
      const d = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14, offset }));
      const f = tenonFound(d, apronNamed(d, 'Apron'));
      expect(f.seated).toBe(true);
      close(f.tenonOffset, offset);
      expect(f.side).toBe('front');
    }
  });

  it('Fit keeps the STORED tenon: the project switched to metric after Add (whose shoulders and offset would differ), moved 1/2" up, re-fits seated, the tenons unchanged', () => {
    const s0 = squareStoolDocument();
    const imperial = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14 }));
    const d: SloydDocument = moved({ ...imperial, units: MM }, 'Apron', [0, 0.5, 0]);
    const before = apronNamed(d, 'Apron');
    expect(tenonFound(d, before).seated).toBe(false);
    const next = applyRefit(d, refitOf(d, before.id));
    const a = apronNamed(next, 'Apron');
    expect(rectTenonsOf(a)).toEqual(rectTenonsOf(before));
    expect(tenonFound(next, a).seated).toBe(true);
    mouthsExact(next);
    expect(mortiseJoints(flatDocument(next))).toHaveLength(2);
    expect(violations(next)).toEqual([]);
  });

  it('a hand-shortened max-end tenon (3/8", the stock 1/8" shorter, its shoulder still on the face): found per end, a fitted no-op, and re-fitted at its own length after a move', () => {
    const s0 = squareStoolDocument();
    const d0 = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14 }));
    const a0 = apronNamed(d0, 'Apron');
    expect(a0.rotation).toBe(0);
    const short = mapWorld(d0, (w) => w.map((b) => (b.id !== a0.id ? b : { ...b, length: b.length - 1 / 8,
      rectTenons: rectTenonsOf(b).map((t) => (t.end === 'max' ? { ...t, length: 3 / 8 } : t)) })));
    const f = tenonFound(short, apronNamed(short, 'Apron'));
    expect(f.seated).toBe(true);
    close(f.clearance[0], 1 / 16);
    close(f.clearance[1], 9 / 16 - 3 / 8);
    expect(applyRefit(short, refitOf(short, a0.id))).toEqual(short);
    const d = moved(short, 'Apron', [0, 0.5, 0]);
    const next = applyRefit(d, refitOf(d, a0.id));
    const a = apronNamed(next, 'Apron');
    // Against Add's own apron at the moved top and the found reveal (both tenons 1/2"): 1/8" shorter, the same min corner.
    const p = apronPlan(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14.5 }, { offset: tenonFound(d, apronNamed(d, 'Apron')).offset });
    if (typeof p === 'string') throw new Error(p);
    const fresh = p.apron;
    close(a.length, fresh.length - 1 / 8);
    for (const q of [0, 1, 2] as const) close(a.position[q], fresh.position[q]);
    expect(tenonFound(next, a).seated).toBe(true);
    mouthsExact(next);
    expect(mortisesOf(named(next, 'Front left')).map((m) => m.depth)).toEqual([9 / 16]);
  });

  it('an end whose leg offers no free mortise (its only one holds another part\'s tenon): the other end\'s clearance; Fit cuts a NEW mortise there, appended, and leaves the held one', () => {
    const s0 = squareStoolDocument();
    const d0 = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 10 }));
    const a0 = apronNamed(d0, 'Apron');
    // A one-tenoned copy where the apron was: its min tenon holds Front left's mortise (it is no apron itself: one end).
    const copy: Board = { ...a0, id: 'copy', name: 'Copy', rectTenons: rectTenonsOf(a0).filter((t) => t.end === 'min').map((t) => ({ ...t, id: 'ct' })) };
    // Moved 3" up, then back onto the legs' axis plane there (the raked legs move it; a kept reveal of that size is out of reach).
    const up = moved({ ...d0, boards: [...d0.boards, copy] }, 'Apron', [0, 3, 0]);
    const d = moved(up, 'Apron', [0, 0, 0 - tenonFound(up, apronNamed(up, 'Apron')).offset]);
    expect(found(d, apronNamed(d, 'Copy'))).toBeNull();
    const held = mortisesOf(named(d, 'Front left'))[0]!;
    const f = tenonFound(d, apronNamed(d, 'Apron'));
    expect([f.seated, f.top]).toEqual([false, 13]);
    close(f.clearance[0], 1 / 16);
    close(f.clearance[1], 1 / 16);
    const next = applyRefit(d, refitOf(d, a0.id));
    const fl = mortisesOf(named(next, 'Front left'));
    expect(fl).toHaveLength(2);
    expect(fl[0]).toEqual(held);
    expect(fl[1]!.depth).toBe(1 / 2 + 1 / 16);
    expect(mortisesOf(named(next, 'Front right')).map((m) => m.id)).toEqual(mortisesOf(named(d, 'Front right')).map((m) => m.id));
    expect(tenonFound(next, apronNamed(next, 'Apron')).seated).toBe(true);
    mouthsExact(next);
  });

  it('the back apron moved 1/4" down, sharing the front\'s mortises through the links: one closure, the shared mortise planned in two places refuses, naming both', () => {
    for (const [dx, dz] of SHIFTS) {
      const d = moved(tenonStool(dx, dz), 'Apron (1)', [0, -0.25, 0]);
      const [front, back] = apronsOf(d) as [Board, Board];
      expect(tenonFound(d, back).seated).toBe(false);
      expect(tenonFound(d, front).seated).toBe(true);
      expect(apronRefitPlan(d, front.id)).toBe(apronClosureDisagrees([front.name, back.name]));
      expect(apronRefitPlan(d, back.id)).toBe(apronClosureDisagrees([back.name, front.name]));
    }
  });

  // ---- Task 9 review, fix round 1.

  it('fix 1: in-line aprons on a middle post, both moved up (1/2", 1/4"): each re-fits to its OWN mortise in B (nearest the shoulder, entered from its side), ids kept', () => {
    const doc = migrateDocument({ ...createDocument('Posts'), boards: [post('a', 'A', -12), post('b', 'B', 0), post('c', 'C', 12)] });
    const o = { ...STOOL_TENONS, top: 20 };
    let d0 = applyApronPlan(doc, tplanOf(doc, ['a', 'b'], o));
    d0 = applyApronPlan(d0, tplanOf(d0, ['b', 'c'], o));
    const jointsOf = (x: SloydDocument) => {
      const f = flatDocument(x);
      return mortiseJoints(f).map((j) => `${f.boards[j.tenonPart]!.name}:${j.tenon}>${f.boards[j.mortisePart]!.name}:${j.mortise}`).sort();
    };
    const before = jointsOf(d0);
    expect(before).toHaveLength(4);
    const d = moved(moved(d0, 'Apron', [0, 0.5, 0]), 'Apron (1)', [0, 0.25, 0]);
    expect(mortiseJoints(flatDocument(d))).toHaveLength(0);
    for (const n of ['Apron', 'Apron (1)']) expect(tenonFound(d, apronNamed(d, n)).seated).toBe(false);
    const one = applyRefit(d, refitOf(d, apronNamed(d, 'Apron').id));
    const next = applyRefit(one, refitOf(one, apronNamed(one, 'Apron (1)').id));
    expect(jointsOf(next)).toEqual(before);
    expect(allIds(next)).toEqual(allIds(d));
    mouthsExact(next);
    expect(apronNamed(next, 'Apron').position[1] + 3).toBe(20.5);
    expect(apronNamed(next, 'Apron (1)').position[1] + 3).toBe(20.25);
  });

  it('fix 1: the candidates are filtered: a FREE mortise on B\'s far face, nearer the moved shoulder than its own, is never taken', () => {
    const doc = migrateDocument({ ...createDocument('Posts'), boards: [post('a', 'A', -12), post('b', 'B', 0), post('c', 'C', 12)] });
    // Facing: B–C at Top 22 then deleted (its mortise in B stays, free, on B's +X face); A–B at 20 moved 2" up: its own
    // mortise is 2" from the shoulder, the far-face one about 1.5".
    let d0 = applyApronPlan(doc, tplanOf(doc, ['a', 'b'], { ...STOOL_TENONS, top: 20 }));
    d0 = applyApronPlan(d0, tplanOf(d0, ['b', 'c'], { ...STOOL_TENONS, top: 22 }));
    d0 = { ...d0, boards: d0.boards.filter((b) => b.name !== 'Apron (1)') };
    const own = mortisesOf(named(d0, 'B')).map((m) => m.id);
    const d = moved(d0, 'Apron', [0, 2, 0]);
    const next = applyRefit(d, refitOf(d, apronNamed(d, 'Apron').id));
    const [ownB, farB] = own.map((id) => mortisesOf(named(next, 'B')).find((m) => m.id === id)!);
    expect(farB).toEqual(mortisesOf(named(d, 'B')).find((m) => m.id === own[1])); // the far-face one untouched
    expect(ownB).not.toEqual(mortisesOf(named(d, 'B')).find((m) => m.id === own[0]));
    expect(tenonFound(next, apronNamed(next, 'Apron')).seated).toBe(true);
  });

  /** The stool with tenoned front and back aprons only (offset `offset`), LINKED as the store's Link does, its legs unleaned
   *  and both right legs moved 1/4" outward (the dowels' AP-R18 fixture). */
  const linkedTenonPair = (offset: number, mirrored = false): SloydDocument => {
    const o = { ...STOOL_TENONS, offset };
    let d = squareStoolDocument();
    d = applyApronPlan(d, tplanOf(d, pairNamed(d, 'Front right', 'Front left'), o));
    d = applyApronPlan(d, tplanOf(d, pairNamed(d, 'Back left', 'Back right'), o));
    const flat = mapWorld(linkedAprons(d), (w) => w.map((b) => (b.posture !== 'upright' ? b
      : { ...b, lean: undefined, ...(b.name.endsWith('right') ? { position: [b.position[0] + Math.sign(b.position[0] + b.width / 2) * 0.25, b.position[1], b.position[2]] as V3 } : {}) })));
    return mirrored ? { ...flat, boards: flat.boards.map((b) => (b.name === 'Apron (1)' ? { ...b, mirrored: true as const } : b)) } : flat;
  };

  it('fix 2a (AP-R18, tenons): linked front and back tenoned aprons at offset 0 on unleaned legs, the right legs 1/4" out: the closure re-fits both through the Shape, 4 seated joints (and with the back MIRRORED)', () => {
    for (const mirrored of [false, true]) {
      const d = linkedTenonPair(0, mirrored);
      const [front, back] = [apronNamed(d, 'Apron'), apronNamed(d, 'Apron (1)')];
      expect(back.shape).toBe(front.shape);
      expect(back.shape).toBe('sh-apron');
      for (const a of [front, back]) expect(tenonFound(d, a).seated, `${mirrored} ${a.name}`).toBe(false);
      const p = refitOf(d, front.id);
      expect(p.aprons.map((e) => e.id)).toEqual([front.id, back.id]);
      const next = applyRefit(d, p);
      for (const n of ['Apron', 'Apron (1)']) expect(tenonFound(next, apronNamed(next, n)).seated, `${mirrored} ${n}`).toBe(true);
      expect(mortiseJoints(flatDocument(next))).toHaveLength(4);
      expect(apronNamed(next, 'Apron (1)').shape).toBe('sh-apron');
      expect(Boolean(apronNamed(next, 'Apron (1)').mirrored)).toBe(mirrored);
      mouthsExact(next);
      expect(applyRefit(next, refitOf(next, front.id))).toEqual(next);
    }
  });

  it('fix 2b (AP-R18, tenons; fix round 2): linked at the default 1/8" offset the ONE shared tenon sits toward the outside of one apron and the inside of the other: its own sentence, verbatim, both orders; nothing written', () => {
    const d = deepFreeze(linkedTenonPair(1 / 8));
    const before = JSON.stringify(d);
    const [front, back] = [apronNamed(d, 'Apron'), apronNamed(d, 'Apron (1)')];
    expect(apronRefitPlan(d, front.id)).toBe(
      'These linked aprons share one tenon, offset toward the outside of one and the inside of the other: Apron, Apron (1) — delete one, fit the other again, then add it back.');
    expect(apronRefitPlan(d, back.id)).toBe(apronLinkedTenons(['Apron (1)', 'Apron']));
    expect(JSON.stringify(d)).toBe(before);
  });

  it('fix round 2, item 4: the remedy resolves it — unlinking alone does not (Fit keeps the tenon as found: the legs\' shared mortise is still needed in two places); deleting one, fitting the other again, then adding it back does (and without the Fit, adding it back refuses)', () => {
    const d = linkedTenonPair(1 / 8);
    // Unlinked (each part its resolved self, the Shape gone): the back's tenon still faces in.
    const unlinked: SloydDocument = { ...d, shapes: d.shapes.filter((x) => x.id !== 'sh-apron'),
      boards: d.boards.map((b) => (b.name === 'Apron' || b.name === 'Apron (1)' ? { ...worldParts(d).find((w) => w.id === b.id)!, shape: undefined } as Board : b)) };
    expect(apronRefitPlan(unlinked, apronNamed(unlinked, 'Apron').id)).toBe(apronClosureDisagrees(['Apron', 'Apron (1)']));
    // The remedy, in the sentence's order: delete one (the Shape left with one user dissolves on load), fit the other again,
    // then add it back. Skipping the Fit refuses: the deleted apron's mortise stays in the shared leg until the other is fitted.
    const back = apronNamed(d, 'Apron (1)');
    const deleted = migrateDocument({ ...d, boards: d.boards.filter((b) => b.id !== back.id) });
    expect(apronPlan(deleted, pairNamed(deleted, 'Back left', 'Back right'), { ...STOOL_TENONS, offset: 1 / 8 }))
      .toBe(apronDifferentMortise('Back left'));
    const fitted = applyRefit(deleted, refitOf(deleted, apronNamed(deleted, 'Apron').id));
    const again = applyApronPlan(fitted, tplanOf(fitted, pairNamed(fitted, 'Back left', 'Back right'), { ...STOOL_TENONS, offset: 1 / 8 }));
    for (const n of ['Apron', 'Apron (1)']) expect(tenonFound(again, apronNamed(again, n)).seated, n).toBe(true);
    expect(mortiseJoints(flatDocument(again))).toHaveLength(4);
    mouthsExact(again);
  });

  it('fix round 2, item 1: linked aprons whose shared values AGREE but whose tops differ (one moved 1/4" down) are the legs\' shared holes, not a linked disagreement — dowels and tenons', () => {
    const dowels = moved(mapWorld(linkedAprons(fourAprons()), (w) => w.map((b) => (b.posture === 'upright' ? { ...b, lean: undefined } : b))),
      'Apron (1)', [0, -0.25, 0]);
    expect(apronNamed(dowels, 'Apron (1)').shape).toBe('sh-apron');
    expect(apronRefitPlan(dowels, apronNamed(dowels, 'Apron').id)).toBe(apronClosureDisagrees(['Apron', 'Apron (1)']));
    const tenons = moved(linkedTenonPair(0), 'Apron (1)', [0, -0.25, 0]);
    expect(apronRefitPlan(tenons, apronNamed(tenons, 'Apron').id)).toBe(apronClosureDisagrees(['Apron', 'Apron (1)']));
  });

  it('fix round 2, item 1: linked aprons whose shared values DIFFER (raked legs: mirrored end cuts) and whose tops differ: the linked sentence', () => {
    const d = moved(linkedAprons(fourAprons()), 'Apron (1)', [0, -0.25, 0]);
    expect(apronRefitPlan(d, apronNamed(d, 'Apron').id)).toBe(apronLinkedDisagree(['Apron', 'Apron (1)']));
  });

  it('fix round 2, item 3: a FREE mortise on an ADJACENT face of a square-set raked leg, nearer the moved shoulder, is never taken', () => {
    const s0 = squareStoolDocument();
    let d0 = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 10 }));
    const frontIds = new Set(worldParts(d0).flatMap((b) => mortisesOf(b).map((m) => m.id)));
    d0 = applyApronPlan(d0, tplanOf(d0, pairNamed(d0, 'Front right', 'Back right'), { ...STOOL_TENONS, top: 12.5 }));
    d0 = { ...d0, boards: d0.boards.filter((b) => b.name !== 'Apron (1)') };
    const before = new Map(worldParts(d0).filter((b) => b.posture === 'upright').map((b) => [b.name, mortisesOf(b)]));
    const up = moved(d0, 'Apron', [0, 2.5, 0]);
    const d = moved(up, 'Apron', [0, 0, 0 - tenonFound(up, apronNamed(up, 'Apron')).offset]);
    const next = applyRefit(d, refitOf(d, apronNamed(d, 'Apron').id));
    expect(tenonFound(next, apronNamed(next, 'Apron')).seated).toBe(true);
    // Only the front apron's two mortises (and their links' copies) moved: the side's, now free, are untouched.
    for (const [name, ms] of before) {
      const now = mortisesOf(named(next, name));
      expect(now.map((m) => m.id), name).toEqual(ms.map((m) => m.id));
      const changed = now.filter((m, i) => JSON.stringify(m) !== JSON.stringify(ms[i])).map((m) => m.id);
      expect(changed.length, name).toBe(1);
      expect(frontIds.has(changed[0]!), name).toBe(true);
    }
  });

  it('fix round 2, item 2: a nearer free hand-made mortise of ANOTHER section on Post B\'s entry face (1/2" × 1/4", 3-1/2" above the apron\'s own) is never taken: the apron moved 2" up re-fits its own, the hand one untouched', () => {
    const doc = postsDoc();
    const d0 = applyApronPlan(doc, tplanOf(doc, ['a', 'b'], { ...STOOL_TENONS, top: 20 }));
    const pb = named(d0, 'Post B');
    const own = mortisesOf(pb)[0]!;
    const centre = (b: Board, m: Mortise) => { const c = mortiseFrame(b, m).centre; return toWorld(b, { length: c[0], width: c[1], thickness: c[2] }); };
    const station = own.along === 'length' && own.alongFrom === 'min' ? own.station + 3.5 : own.station - 3.5;
    const hand: Mortise = { ...own, id: 'hand', long: 0.5, short: 0.25, station };
    const d1 = mapWorld(d0, (w) => w.map((b) => (b.id === pb.id ? withMortises(b, [...mortisesOf(b), hand]) : b)));
    const pb1 = named(d1, 'Post B');
    close(centre(pb1, hand)[1] - centre(pb1, own)[1], 3.5);
    const d = moved(d1, 'Apron', [0, 2, 0]);
    const next = applyRefit(d, refitOf(d, apronNamed(d, 'Apron').id));
    expect(mortisesOf(named(next, 'Post B')).find((m) => m.id === 'hand')).toEqual(hand);
    expect(mortisesOf(named(next, 'Post B')).find((m) => m.id === own.id)).not.toEqual(own);
    expect(tenonFound(next, apronNamed(next, 'Apron')).seated).toBe(true);
  });

  it('fix 3 (tenons): the plan names the apron it is given (`keep.name`), never a fresh `Apron (n)`; a re-fit\'s tenon refusal names the fitted apron', () => {
    const doc = postsDoc();
    const o = { ...STOOL_TENONS, top: 20 };
    const d = applyApronPlan(doc, tplanOf(doc, ['a', 'b'], o));
    const a = apronNamed(d, 'Apron');
    const fat = rectTenonsOf(a).map((t) => ({ ...t, thickness: 0.75, thicknessInset: 0 })) as [RectTenon, RectTenon];
    // On the bare posts (no mortise in the way): without a name the plan mints `Apron`; with one it uses it.
    expect(apronPlan(doc, ['a', 'b'], o, { offset: 0, tenons: fat })).toBe(apronTenonFaulted('Apron', 'leave no shoulder'));
    expect(apronPlan(doc, ['a', 'b'], o, { offset: 0, tenons: fat, name: 'Side rail' })).toBe(apronTenonFaulted('Side rail', 'leave no shoulder'));
    // Through Fit: a hand-made bore 1" in from the max end, clear of the tenon as built; Post B moved 3/4" closer brings the max
    // end to it, so the kept tenon would run into it.
    const hand: HoleRow = { id: 'hand', face: 'width', from: 'max', diameter: 0.25, depth: 1, along: 'length', alongFrom: 'min',
      station: a.length - 1, count: 1, pitch: 0, acrossFrom: 'min', inset: a.thickness / 2 };
    const holed = mapWorld(d, (w) => w.map((b) => (b.id === a.id ? { ...b, holes: [hand] } : b)));
    expect(tenonFound(holed, apronNamed(holed, 'Apron')).seated).toBe(true);
    const near = mapWorld(holed, (w) => w.map((b) => (b.name === 'Post B' ? { ...b, position: [b.position[0] - 0.75, b.position[1], b.position[2]] as V3 } : b)));
    expect(apronRefitPlan(near, a.id)).toBe(apronTenonFaulted('Apron', 'run into another feature'));
  });

  it('fix 3 (dowels): a re-fit whose fresh apron\'s own bores meet names the fitted apron, not a fresh `Apron (1)`', () => {
    const doc = postsDoc();
    const p = apronPlan(doc, ['a', 'b'], { ...D, top: 20, apronDepth: 5 });
    if (typeof p === 'string') throw new Error(p);
    const d0 = applyPlan(doc, p);
    const d = mapWorld(d0, (w) => w.map((b) => (b.name === 'Post B' ? { ...b, position: [b.position[0] - 1, b.position[1], b.position[2]] as V3 } : b)));
    expect(found(d, apronNamed(d, 'Apron'))!.seated).toBe(false);
    expect(apronRefitPlan(d, apronNamed(d, 'Apron').id)).toBe(apronBoreFaulted('Apron', 'meet another hole'));
  });

  it('fix 5: a hand-made INWARD-offset tenon (1/8" toward the inside) is kept as it is: Add\'s offset range is not applied, it re-fits seated', () => {
    const doc = postsDoc();
    const d0 = applyApronPlan(doc, tplanOf(doc, ['a', 'b'], { ...STOOL_TENONS, top: 20 }));
    const a0 = apronNamed(d0, 'Apron');
    const d = mapWorld(d0, (w) => w.map((b) => (b.id !== a0.id ? b
      : { ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, thicknessInset: t.thicknessInset + 1 / 4 })) })));
    const f = tenonFound(d, apronNamed(d, 'Apron'));
    expect(f.seated).toBe(false);
    close(f.tenonOffset, -1 / 8);
    const next = applyRefit(d, refitOf(d, a0.id));
    expect(rectTenonsOf(apronNamed(next, 'Apron'))).toEqual(rectTenonsOf(apronNamed(d, 'Apron')));
    expect(tenonFound(next, apronNamed(next, 'Apron')).seated).toBe(true);
    mouthsExact(next);
  });

  it('fix 6: the readout prints both tenons when the two ends differ (the hand-shortened max end)', () => {
    const s0 = squareStoolDocument();
    const d0 = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14 }));
    const a0 = apronNamed(d0, 'Apron');
    const short = mapWorld(d0, (w) => w.map((b) => (b.id !== a0.id ? b : { ...b, length: b.length - 1 / 8,
      rectTenons: rectTenonsOf(b).map((t) => (t.end === 'max' ? { ...t, length: 3 / 8 } : t)) })));
    expect(apronReadout('Front left', 'Front right', tenonFound(short, apronNamed(short, 'Apron')), IN)).toBe(
      'Between Front left and Front right, top at 14" · tenons 1/4" × 2-1/4" × 1/2" at one end, 1/4" × 2-1/4" × 3/8" at the other, offset 1/8" toward the front');
  });

  describe('through mortises and kerfs (through-tenons spec §6.3)', () => {
    const single = () => {
      const s0 = squareStoolDocument();
      const d0 = applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14 }));
      return { d0, apron: apronNamed(d0, 'Apron') };
    };
    /** The min-end tenon lengthened by 1/8" by hand (shoulder fixed, the part grows), its mortise made through. */
    const throughMin = () => {
      const { d0, apron } = single();
      const grown = growForTenon(d0, apron.id, 'min', 1 / 8, (b) => rectTenonsOf(b).map((t) => (t.end === 'min' ? { ...t, length: t.length + 1 / 8 } : t)));
      if (typeof grown === 'string') throw new Error(grown);
      const fl = named(grown, 'Front left');
      const m0 = mortisesOf(fl)[0]!;
      const d = mapWorld(grown, (w) => w.map((b) => (b.id !== fl.id ? b : withMortises(b, mortisesOf(b).map((m) => {
        const { depth: _d, ...rest } = m;
        return m.id === m0.id ? { ...rest, through: true as const } : m;
      })))));
      return { d, m0 };
    };

    it('both tenons given 2 kerfs by hand: Fit after a move keeps the wedge fields exactly and stays seated', () => {
      const { d0, apron } = single();
      const kerfed = mapWorld(d0, (w) => w.map((b) => (b.id !== apron.id ? b
        : { ...b, rectTenons: rectTenonsOf(b).map((t) => ({ ...t, wedges: 2 as const, wedgeDepth: 3 / 8, wedgeKerf: 1 / 16 })) })));
      expect(tenonFound(kerfed, apronNamed(kerfed, 'Apron')).seated).toBe(true);
      const d = moved(kerfed, 'Apron', [0, 0.5, 0]);
      const next = applyRefit(d, refitOf(d, apron.id));
      for (const t of rectTenonsOf(apronNamed(next, 'Apron'))) expect([t.wedges, t.wedgeDepth, t.wedgeKerf]).toEqual([2, 3 / 8, 1 / 16]);
      expect(rectTenonsOf(apronNamed(next, 'Apron')).map((t) => t.id)).toEqual(rectTenonsOf(apronNamed(d, 'Apron')).map((t) => t.id));
      expect(tenonFound(next, apronNamed(next, 'Apron')).seated).toBe(true);
      mouthsExact(next);
    });

    it('a through min-end mortise stays THROUGH (no depth) after Fit; the other end stays blind at its kept depth; seated', () => {
      const { d, m0 } = throughMin();
      expect(tenonFound(d, apronNamed(d, 'Apron')).seated).toBe(true);
      const moved0 = moved(d, 'Apron', [0, 0.5, 0]);
      const next = applyRefit(moved0, refitOf(moved0, apronNamed(moved0, 'Apron').id));
      const fl = mortisesOf(named(next, 'Front left'));
      expect(fl).toHaveLength(1);
      expect(fl[0]!.id).toBe(m0.id);
      expect(fl[0]!.through).toBe(true);
      expect('depth' in fl[0]!).toBe(false);
      expect(mortisesOf(named(next, 'Front right')).map((m) => m.depth)).toEqual([1 / 2 + 1 / 16]);
      expect(tenonFound(next, apronNamed(next, 'Apron')).seated).toBe(true);
    });

    it('a fitted through apron re-fits changing nothing', () => {
      const { d } = throughMin();
      expect(applyRefit(d, refitOf(d, apronNamed(d, 'Apron').id))).toEqual(d);
    });

    /** Fit again's re-plan of the apron (as `apronRefitPlan` calls `apronPlan`), its kept depths overridden by `depths`. */
    const replan = (doc: SloydDocument, depths: readonly [number | 'through', number | 'through']) => {
      const apron = apronNamed(doc, 'Apron');
      const f = tenonFound(doc, apron);
      const plan = apronPlan(doc, [f.legs[0].id, f.legs[1].id], {
        joint: 'tenons', top: f.top, width: apron.width, thickness: apron.thickness, tenon: f.tenon, tenonLength: f.tenonLength, offset: f.tenonOffset,
      }, { offset: f.offset, tenons: f.tenons, name: 'Apron', depths }, new Set([apron.id]));
      return { plan, f };
    };
    it('final review item 3: a reused seated mortise keeps the kept kind, or the plan refuses naming the leg (never a silent change of kind)', () => {
      // Every mortise here is seated, so the reuse branch is the one taken. The kept kinds as stored: the plan goes ahead.
      const { d0 } = single();
      expect(typeof replan(d0, [9 / 16, 9 / 16]).plan).toBe('object');
      const { d } = throughMin();
      expect(typeof replan(d, ['through', 9 / 16]).plan).toBe('object');
      // A kept THROUGH depth onto a seated BLIND mortise refuses, naming that end's leg.
      expect(replan(d0, ['through', 9 / 16]).plan).toBe(apronDifferentMortise('Front left'));
      expect(replan(d0, [9 / 16, 'through']).plan).toBe(apronDifferentMortise('Front right'));
      // A kept BLIND depth onto the seated THROUGH mortise refuses, naming Front left (the through end's leg).
      expect(replan(d, [5 / 8 + 1 / 16, 9 / 16]).plan).toBe(apronDifferentMortise('Front left'));
      expect(replan(d, [9 / 16, 'through']).plan).toBe(apronDifferentMortise('Front left'));
    });

    it('a blocker in a kept through mortise\'s new way refuses, naming the leg (a hand mortise where the moved apron needs it)', () => {
      const { d } = throughMin();
      const fl = named(d, 'Front left');
      const m0 = mortisesOf(fl)[0]!;
      const { through: _t, ...rest } = m0;
      const blocker: Mortise = { ...rest, id: 'blocker', station: m0.station + 0.25, depth: 1 / 4 };
      const bad = moved(mapWorld(d, (w) => w.map((b) => (b.id === fl.id ? withMortises(b, [...mortisesOf(b), blocker]) : b))), 'Apron', [0, 0.5, 0]);
      expect(apronRefitPlan(bad, apronNamed(bad, 'Apron').id)).toBe(apronDifferentMortise('Front left'));
    });
  });

  describe('Haunched (haunched tenons spec §6.3)', () => {
    const HAUNCHED: TenonApronOptions = { ...STOOL_TENONS, haunched: true };
    const front = (doc: SloydDocument, o: TenonApronOptions) => applyApronPlan(doc, tplanOf(doc, pairNamed(doc, 'Front right', 'Front left'), o));
    const wdir = (b: Board, v: V3): number => {
      const o = toWorld(b, { length: 0, width: 0, thickness: 0 });
      return toWorld(b, { length: v[0], width: v[1], thickness: v[2] })[1] - o[1];
    };
    const dirOfWidth = (b: Board): V3 => [0, wdir(b, [0, 1, 0]), 0];
    /** Whether the mortise's step lies toward world UP (its `haunchSide` end of the frame's `long` edge). */
    const worldStepUp = (leg: Board, m: Mortise): boolean => (m.haunchSide === 'max' ? 1 : -1) * wdir(leg, mortiseFrame(leg, m).long) > 0;
    const stools = () => [['plumb', squareStoolDocument()], ['raked 8', stoolWithRake(8)], ['raked 12', stoolWithRake(12)]] as const;

    it('every tenon gets a haunch toward world-UP, inset 0, a third of the length rounded down; each mortise the step; seated; clean', () => {
      for (const [label, s0] of stools()) {
        const d = front(s0, HAUNCHED);
        const apron = apronNamed(d, 'Apron');
        for (const t of rectTenonsOf(apron)) {
          const up = dirOfWidth(apron)[1] > 0 ? 'max' : 'min';
          expect([label, t.haunchFrom, t.haunchInset, t.haunchLength]).toEqual([label, up, 0, 1 / 8]);
        }
        for (const leg of ['Front right', 'Front left']) {
          const ms = mortisesOf(named(d, leg));
          expect(ms, label).toHaveLength(1);
          expect(ms[0]!.haunchSide, label).toBeDefined();
          expect(ms[0]!.haunchDepth, label).toBeCloseTo(1 / 8 + 1 / 16, 9);
          expect(ms[0]!.haunchLong, label).toBeCloseTo(0.5, 9);
          expect(Object.keys(ms[0]!).filter((k) => k.startsWith('haunch')), label).toEqual(['haunchSide', 'haunchLong', 'haunchDepth']);
        }
        expect(tenonFound(d, apronNamed(d, 'Apron')).seated, label).toBe(true);
      }
    });

    it('the metric default length rounds down to the grid (at least one step)', () => {
      const s0: SloydDocument = { ...squareStoolDocument(), units: MM };
      const p = apronPlan(s0, pairNamed(s0, 'Front right', 'Front left'), HAUNCHED);
      if (typeof p === 'string') throw new Error(p);
      const t = rectTenonsOf(p.apron)[0]!;
      expect(t.haunchLength! * 25.4).toBeCloseTo(4, 6);
    });

    it('legs level with the apron top: the step leaves through the leg top, no fault; taller legs: a blind step, no fault', () => {
      const s0 = squareStoolDocument();
      // top 16 = the legs' levelled tops: the step runs out through the leg's top, and is not a fault.
      const level = front(s0, HAUNCHED);
      // top 14: the legs stand 2" taller than the apron top, the pocket stays inside the leg (blind step).
      const tall = front(s0, { ...HAUNCHED, top: 14 });
      for (const [label, d, runsOut] of [['level', level, true], ['taller', tall, false]] as const) {
        expect(tenonFound(d, apronNamed(d, 'Apron')).seated, label).toBe(true);
        for (const leg of ['Front right', 'Front left']) {
          const l = named(d, leg);
          expect(mortiseFaults(l, mortisesOf(l)[0]!, d.bandTypes), `${label} ${leg}`).toEqual([]);
          expect(mortiseDrawState(l, mortiseShapes(l)[0]!, d.bandTypes).runsOut, `${label} ${leg}`).toBe(runsOut);
        }
      }
    });

    it('mirror-linked legs: both seat, the step up on both', () => {
      const d = tenonStool(0, 0, HAUNCHED);
      for (const a of ['Apron', 'Apron (1)', 'Apron (2)', 'Apron (3)']) expect(tenonFound(d, apronNamed(d, a)).seated, a).toBe(true);
      for (const leg of ['Front right', 'Front left', 'Back left', 'Back right']) {
        for (const m of mortisesOf(named(d, leg))) {
          expect(m.haunchSide, leg).toBeDefined();
          const l = named(d, leg);
          expect(worldStepUp(l, m), leg).toBe(true);
        }
      }
    });

    it('Haunched off (or false) is JSON-equal to today\'s plan (pinned from the base commit 8eed8a94, ids masked)', () => {
      const s0 = squareStoolDocument();
      const ids = pairNamed(s0, 'Front right', 'Front left');
      const strip = (p: ApronPlan) => JSON.stringify(p).replace(/"id":"[^"]*"/g, '"id":"_"');
      for (const o of [STOOL_TENONS, { ...STOOL_TENONS, haunched: false }]) expect(strip(tplanOf(s0, ids, o))).toBe(TODAYS_PLAN);
      expect(TODAYS_PLAN).not.toContain('haunch');
    });

    it('Fit after a leg move keeps the haunch fields exactly, re-plans the steps, stays seated; a no-op re-fit changes nothing', () => {
      const s0 = squareStoolDocument();
      const d0 = front(s0, { ...HAUNCHED, top: 14 });
      const apron = apronNamed(d0, 'Apron');
      expect(applyRefit(d0, refitOf(d0, apron.id))).toEqual(d0);
      const d = moved(d0, 'Apron', [0, 0.5, 0]);
      const next = applyRefit(d, refitOf(d, apron.id));
      const keys = (t: RectTenon) => [t.haunchFrom, t.haunchInset, t.haunchLength];
      expect(rectTenonsOf(apronNamed(next, 'Apron')).map(keys)).toEqual(rectTenonsOf(apron).map(keys));
      for (const leg of ['Front right', 'Front left']) {
        const ms = mortisesOf(named(next, leg));
        expect(ms).toHaveLength(1);
        expect(ms[0]!.haunchDepth).toBeCloseTo(1 / 8 + 1 / 16, 9);
      }
      expect(tenonFound(next, apronNamed(next, 'Apron')).seated).toBe(true);
      mouthsExact(next);
    });

    it('Fit on a haunched apron whose legs were splayed past 45°: the tilt sentence (never the haunch\'s), writes nothing', () => {
      const mk = (deg: number): SloydDocument => {
        const x = slopeOf(deg);
        const leg = (id: string, name: string, c: number, sx: number) => createBoard({ id, name, posture: 'upright', length: 30, width: 1.5,
          thickness: 1.5, position: [c - 0.75, 0, -0.75], lean: { x: sx, z: 0, face: chooseFace(createBoard({ posture: 'upright' }), sx, 0) } });
        return { ...createDocument('Splay'), boards: [leg('a', 'A', -20, -x), leg('b', 'B', 20, x)] } as SloydDocument;
      };
      const o: TenonApronOptions = { ...HAUNCHED, top: 22 };
      const d0 = applyApronPlan(mk(30), tplanOf(mk(30), ['a', 'b'], o));
      const f = tenonFound(d0, apronNamed(d0, 'Apron'));
      // Fit again's re-plan (as `apronRefitPlan` calls it) of the kept haunched tenons on the legs as they now are.
      const refit = (doc: SloydDocument) => apronPlan(doc, ['a', 'b'], { ...o, tenon: f.tenon, tenonLength: f.tenonLength, offset: f.tenonOffset },
        { offset: f.offset, tenons: f.tenons, name: 'Apron', depths: [9 / 16, 9 / 16] }, new Set());
      expect(typeof refit(mk(30))).toBe('object');
      expect(refit(mk(46))).toBe(apronMortiseTooSteep('A'));
    });

    it('Fit never drops a haunch: a hand mortise in the way of a kept haunched tenon\'s step refuses, naming the leg and the haunch', () => {
      const s0 = squareStoolDocument();
      const d0 = front(s0, { ...HAUNCHED, top: 14 });
      const fl = named(d0, 'Front left');
      const m0 = mortisesOf(fl)[0]!;
      const { haunchSide: _a, haunchLong: _b, haunchDepth: _c, depth: _d, ...rest } = m0;
      const blocker: Mortise = { ...rest, id: 'blocker', station: m0.station + 0.25, depth: 1 / 4 };
      const bad = moved(mapWorld(d0, (w) => w.map((b) => (b.id === fl.id ? withMortises(b, [...mortisesOf(b), blocker]) : b))), 'Apron', [0, 0.5, 0]);
      expect(apronRefitPlan(bad, apronNamed(bad, 'Apron').id)).toBe(apronHaunchUnkept('Front left'));
    });
  });

  it('a hand-made duplicate mortise on a stale apron: ambiguous, naming the leg (the tenon wording); without it, it plans', () => {
    const s0 = squareStoolDocument();
    const d0 = moved(applyApronPlan(s0, tplanOf(s0, pairNamed(s0, 'Front right', 'Front left'), { ...STOOL_TENONS, top: 14 })), 'Apron', [0, 0.5, 0]);
    const fl = named(d0, 'Front left');
    const d = mapWorld(d0, (w) => w.map((b) => (b.id === fl.id ? withMortises(b, [...mortisesOf(b), { ...mortisesOf(b)[0]!, id: 'dup' }]) : b)));
    expect(apronRefitPlan(d, apronNamed(d, 'Apron').id)).toBe(apronAmbiguousMortise('Front left'));
    expect(typeof apronRefitPlan(d0, apronNamed(d0, 'Apron').id)).toBe('object');
  });

  it('moved 3" away: no leg is found (the tenon\'s axis carried past the shoulder by the deepest mortise meets none): a plain part', () => {
    const d = moved(tenonStoolDocument(), 'Apron', [0, 0, 3]);
    expect(found(d, apronNamed(d, 'Apron'))).toBeNull();
  });

  it('the readout\'s tenon branch, verbatim (imperial and metric), and the dowel branch unchanged', () => {
    const d = tenonStoolDocument();
    const f = tenonFound(d, apronNamed(d, 'Apron'));
    expect(apronReadout('Front left', 'Front right', f, IN))
      .toBe('Between Front left and Front right, top at 16" · tenons 1/4" × 2-1/4" × 1/2" at each end, offset 1/8" toward the front');
    expect(apronReadout('A', 'B', { ...f, side: 'left' }, MM)).toBe(
      `Between A and B, top at ${formatLength(16, MM)} · tenons ${formatLength(0.25, MM)} × ${formatLength(2.25, MM)} × ${formatLength(0.5, MM)} at each end, offset ${formatLength(0.125, MM)} toward the left`);
    const dw = fourAprons();
    const g = found(dw, apronNamed(dw, 'Apron'))!;
    expect(apronReadout('Front left', 'Front right', g, IN)).toBe('Between Front left and Front right, top at 16" · 2 dowels 3/8" × 1-5/16" at each end');
    expect(apronAmbiguousMortise('Front left')).toBe('Front left has two mortises this tenon could be in — remove one.');
  });
});

describe('a linked dowelled apron that took its mate\'s end cuts is stale (fu 705, the user\'s ruling)', () => {
  it('the back apron, linked to the front, carries the front\'s across.from: stale, and Fit names the unlink', () => {
    const d0 = fourAprons();
    const d = linkedAprons(d0);
    const [front, back] = apronsOf(d) as [Board, Board];
    const b0 = (apronsOf(d0) as [Board, Board])[1];
    // The premise, read off the parts: the back's own end cuts slope across from max, the Shape's (the front's) from min.
    expect(b0.angleCuts.map((c) => c.across?.from)).toEqual(['max', 'max']);
    expect(back.angleCuts.map((c) => c.across?.from)).toEqual(['min', 'min']);
    expect(back.length).toBe(b0.length);
    expect(dowelFound(d, front)!.seated).toBe(true);
    expect(dowelFound(d, back)!.seated).toBe(false);
    expect(apronRefitPlan(d, back.id)).toBe(apronLinkedDisagree([back.name, front.name]));
  });

  it('a dowelled apron in a definition placed twice, once turned and mirrored: both copies seated (cut as framed in the world)', () => {
    for (const doc0 of [postsDoc(), squareStoolDocument()]) {
      const legs = doc0.boards.some((b) => b.name === 'Post A') ? ['Post A', 'Post B'] : ['Front right', 'Front left'];
      const d0 = add(doc0, legs[0]!, legs[1]!, legs[0] === 'Post A' ? { ...D, top: 20 } : D);
      const doc: SloydDocument = {
        ...d0, boards: [],
        definitions: [{ id: 'def', boards: d0.boards, instances: d0.instances, hardware: [] }],
        instances: [
          { id: 'i1', name: 'One', definition: 'def', position: [0, 0, 0], rotation: 0 },
          { id: 'i2', name: 'Two', definition: 'def', position: [40, 0, 0], rotation: 90, mirrored: true },
        ],
      };
      const aprons = worldParts(doc).filter((b) => b.name === 'Apron');
      expect(aprons).toHaveLength(2);
      for (const a of aprons) expect(dowelFound(doc, a)?.seated, `${legs[0]} ${a.id}`).toBe(true);
    }
  });

  it('a length off its frame is stale too; every apron as added is seated', () => {
    const d0 = fourAprons();
    for (const a of apronsOf(d0)) expect(dowelFound(d0, a)!.seated, a.name).toBe(true);
    const back = (apronsOf(d0) as Board[])[1]!;
    const d = mapWorld(d0, (w) => w.map((b) => (b.id === back.id ? { ...b, length: b.length + 1 / 64 } : b)));
    expect(dowelFound(d, apronNamed(d, back.name))!.seated).toBe(false);
  });
});
