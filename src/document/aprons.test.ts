import { describe, expect, it } from 'vitest';
import type { AngleCut, Board, SloydDocument } from './types';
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
import { worldParts } from './tree';
import { squareStoolDocument } from './stoolFixture';
import { rungLine } from './stretchers';
import { STRETCHER_NOT_SQUARE } from './stretcherText';
import { apronFrame, type ApronFrame } from './aprons';
import { APRON_NOT_SQUARE, apronEndTooSteep, apronOutOfReach } from './apronText';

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
const apronOf = (f: ApronFrame, o = O): Board => createBoard({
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
  const apron = apronOf(f, o);
  const ym = o.top - o.width / 2;
  expect(f.angleCuts.length).toBe(2);
  for (const [i, end] of (['min', 'max'] as const).entries()) {
    const leg = legs[f.legOf[i]]!;
    const other = legs[1 - f.legOf[i]]!;
    for (const p of cutFacePoints(apron, cutAt(f, end))) expect(Math.abs(entryPlaneDistance(leg, other, ym, p))).toBeLessThanOrEqual(1e-9);
    // The centre line's end point, too, lies on that face.
    expect(Math.abs(entryPlaneDistance(leg, other, ym, f.ends[i]))).toBeLessThanOrEqual(1e-9);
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
    const apron = apronOf(f);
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
    const apron = apronOf(f);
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
