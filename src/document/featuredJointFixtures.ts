// TEST-ONLY. Joints on featured parts (joints on featured parts spec §3.4, Task 1): the ADMITTED pairings of a corner joint
// (box joints; through, half-blind and lipped dovetails) with a feature clear of it (an angle cut, a curve, an edge profile),
// each as four parts built BY HAND — `withDovetails` entries and hand-cut finger notches (`notchCuts` over `fingerLayout`, as
// `boxJoints.test.ts`' hand-built set), never the planner (inv 23) — and the two-way intersection oracle over them: a part
// carrying both is exactly the wood the joint keeps AND the feature keeps. Never import a test module instead.
import { expect } from 'vitest';
import { createBoard, stockChecks } from './document';
import type { Board, Dimension, Dovetail, Region } from './types';
import type { Point, Segment } from './cuts';
import { boardBodies, boardEdges, bodyVolume, partGeometry, type Body } from './bodies';
import { dovetailsOf, withDovetails } from './dovetailModel';
import { builtDovetails, dovetailZones } from './dovetails';
import { fingerLayout, fingerSets, fingerSetZone, notchCuts } from './boxJoints';
import { miterCut } from './angleCuts';
import { mirrorDim, mirrorPart } from './frames';
import { geometryBoard, profileView, shapedPart } from './profiles';
import { builtSwept } from './sweep';
import { loop, stopOnArch } from './sweepFixtures';
import { ARCH } from './curveFixtures';
import { bodyMesh, drawsAsBox, holesMesh, partMesh } from '../viewport/grainTiling';

/** One admitted pairing: the part with neither, the joint alone, the feature alone, and both (the same base part each). */
export interface FeaturedCase { name: string; plain: Board; joint: Board; feature: Board; both: Board }

const DIMS: readonly Dimension[] = ['length', 'width', 'thickness'];

/** The four parts of a dovetailed case: `base` carries the feature; `plain` is it without curves, profiles or angle cuts. */
function dovetailed(name: string, base: Board, list: readonly Dovetail[]): FeaturedCase {
  const plain: Board = { ...base, curves: [], profiles: [], angleCuts: [] };
  return { name, plain, joint: withDovetails(plain, list), feature: base, both: withDovetails(base, list) };
}
const tails = (id: string, end: 'min' | 'max', depth: number): Dovetail =>
  ({ id, dim: 'length', end, role: 'tails', count: 3, slope: 8, pin: 0.25, depth });
const apron = (extra: Partial<Board> = {}): Board => createBoard({ length: 30, width: 5, thickness: 0.75, ...extra });

/** Case 1: a half-blind drawer front (on edge: width up), pins at length max, outside max, lap 0.3, a 1/4 roundover all
 *  round its show face (face max). */
const halfBlindFront = (): FeaturedCase => dovetailed('1: half-blind pins + a roundover loop on the show face',
  createBoard({ posture: 'on-edge', length: 20, width: 5, thickness: 0.75, profiles: [loop('p1', 0.25)] }),
  [{ id: 'd1', dim: 'length', end: 'max', role: 'pins', count: 3, slope: 8, pin: 0.25, depth: 0.5, outside: 'max', lap: 0.3 }]);

/**
 * The admitted pairings (spec §3.4, plan Task 1), in the brief's order. Case 2's `Ends and top` is the stored `lipEdges: 'max'`:
 * the planner's `ends-top` is the pin part's J face at world +Y, which on an on-edge front at turn 0 is width max. Case 8's
 * part stands UPRIGHT, so `mirrorPart` mirrors it along width (`mirrorDim`), its J.
 */
export function featuredCases(): FeaturedCase[] {
  const c1 = halfBlindFront();
  const c3 = dovetailed('3: tails at length max + an arch and a stopped swept roundover', stopOnArch, [tails('d1', 'max', 0.75)]);
  const layout = fingerLayout(5, 1)!;
  const fingers = notchCuts(layout, false, 'max', 'length', 'max', 'width', 0.75, ['f1', 'f2', 'f3']);
  const boxPlain = apron();
  const boxFeature: Board = { ...boxPlain, curves: [ARCH] };
  const each = (c: FeaturedCase, name: string, f: (b: Board) => Board): FeaturedCase =>
    ({ name, plain: f(c.plain), joint: f(c.joint), feature: f(c.feature), both: f(c.both) });
  return [
    c1,
    // A 3/8 thumbnail 3/16 deep: the loader keeps a thumbnail only with depth < size (`migrateDocument`), and its waste must
    // sit strictly inside the 1/4 slab (a swept profile meets a box CLOSED, so depth = lap would not be admitted).
    dovetailed('2: lipped pins (lap 1/4, lip 3/8, ends and top) + a 3/8 × 3/16 thumbnail loop on the show face',
      createBoard({ posture: 'on-edge', length: 20, width: 5, thickness: 0.75, profiles: [{ ...loop('p1', 0.375, 'thumbnail'), depth: 3 / 16 }] }),
      [{ id: 'd1', dim: 'length', end: 'max', role: 'pins', count: 3, slope: 8, pin: 0.25, depth: 0.5, outside: 'max', lap: 0.25, lip: 0.375, lipEdges: 'max' }]),
    c3,
    dovetailed('4: tails at both ends + ARCH centred', apron({ curves: [ARCH] }), [tails('d0', 'min', 0.75), tails('d1', 'max', 0.75)]),
    dovetailed('5: tails at length max + an end miter at length min',
      apron({ angleCuts: [{ id: 'a1', ...miterCut({ end: 'min', across: 'width', longSide: 'max', ratio: 1 }, apron()) }] }),
      [tails('d1', 'max', 0.75)]),
    { name: '6: five hand-cut box-joint fingers at length max + ARCH', plain: boxPlain, joint: { ...boxPlain, cuts: fingers },
      feature: boxFeature, both: { ...boxFeature, cuts: fingers } },
    each(c1, '7: case 1 turned to rotation 90', (b) => ({ ...b, rotation: 90 })),
    each(c3, '8: case 3 standing upright, mirrored along J (mirrorPart)', (b) => mirrorPart({ ...b, posture: 'upright' })),
  ];
}

// ---- Point-in-body ------------------------------------------------------------------------------------------------

const vec = (p: Point): [number, number, number] => [p.length, p.width, p.thickness];
type Planes = { n: [number, number, number]; d: number }[];
/** Each body's outward half-spaces (unit normals), from its faces. */
function planesOf(bodies: readonly Body[]): Planes[] {
  return bodies.map((body) => body.faces.filter((f) => f.verts.length >= 3).map((f) => {
    const l = Math.hypot(f.n[0], f.n[1], f.n[2]);
    const n: [number, number, number] = [f.n[0] / l, f.n[1] / l, f.n[2] / l];
    const v = f.verts[0]!;
    return { n, d: n[0] * v[0] + n[1] * v[1] + n[2] * v[2] };
  }));
}
/** How far `p` lies outside one convex body: the largest signed plane distance (≤ 0 inside, 0 on its boundary). */
const outside = (planes: Planes, p: readonly number[]) =>
  planes.reduce((m, h) => Math.max(m, h.n[0] * p[0]! + h.n[1] * p[1]! + h.n[2] * p[2]! - h.d), -Infinity);

const volume = (b: Board) => boardBodies(b).reduce((s, body) => s + bodyVolume(body), 0);

/** An n × n × n grid of cell centres over `r` (part-local); 9 unless asked. */
function grid(r: Region, n = 9): number[][] {
  const out: number[][] = [];
  const at = (x: Dimension, i: number) => r[x][0] + ((i + 0.5) / n) * (r[x][1] - r[x][0]);
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) for (let k = 0; k < n; k += 1) out.push([at('length', i), at('width', j), at('thickness', k)]);
  return out;
}

/** Each corner joint's zone on `b` (part-local): every dovetail zone (`dovetailZones`, J strips included), every finger set's. */
function jointZones(b: Board): Region[] {
  return [...dovetailZones(b), ...fingerSets(b).map((s) => fingerSetZone(b, s))];
}

/**
 * The effective zones (plan Global Constraints, "Slab"): each joint zone with a lapped pins entry's show-face slab removed
 * from its thickness — `[T − lap, T]` for `outside: 'max'`, `[0, lap]` for `min`; a J strip takes its lipped entry's slab.
 * Null where nothing is left. Box joints have none.
 */
// Pairs zones with entries BY INDEX, on `dovetailZones`' contract ("callers index it by the entry"): one zone per stored entry,
// in `dovetailsOf` order, then the J strips (they take the lipped entry's slab), then the finger sets' zones (no slab).
export function effectiveZones(b: Board): Region[] {
  const list = dovetailsOf(b);
  const lipped = list.find((d) => d.lipEdges !== undefined);
  return jointZones(b).map((z, i) => {
    const d = i < list.length ? list[i] : (i < dovetailZones(b).length ? lipped : undefined);
    if (!d || d.role !== 'pins' || d.lap === undefined) return z;
    const t: [number, number] = d.outside === 'max' ? [0, b.thickness - d.lap] : [d.lap, b.thickness];
    return { ...z, thickness: t };
  });
}

/**
 * The two-way intersection oracle (spec §3.4): `both`'s kept wood is exactly the joint's AND the feature's.
 * - volume: vol(both) = vol(joint) + vol(feature) − vol(plain), 1e-9 relative to the plain part;
 * - points: on a 9 × 9 × 9 grid over the whole part, and another over each joint zone (the whole-part grid's cells are
 *   3"+ long, so it never lands inside a joint), `inside(both) === inside(joint) && inside(feature)`, skipping any point
 *   within 1e-6 of a boundary of any of the four parts' bodies; each zone grid must SEE the joint (points the joint
 *   removes) and the grids together the feature, or the check would be vacuous;
 * - the mesh `both` draws is watertight (`unmatchedEdges`).
 * Asserted first, so the identity cannot hold trivially: every stored dovetail BUILDS, a box-joint case reads one finger
 * set, each half removes wood, and a stored profile on a profiled case is swept (no straight fallback).
 */
export function expectIntersection(c: FeaturedCase) {
  expect(builtDovetails(c.joint)).toHaveLength(c.joint.dovetails?.length ?? 0);
  expect(builtDovetails(c.both)).toHaveLength(c.both.dovetails?.length ?? 0);
  if (!c.joint.dovetails) expect(fingerSets(c.joint)).toHaveLength(1);
  if (c.feature.profiles.length > 0) expect(builtSwept(profileView(c.feature))).toHaveLength(c.feature.profiles.length);
  const [vp, vj, vf, vb] = [c.plain, c.joint, c.feature, c.both].map(volume) as [number, number, number, number];
  expect(vj).toBeLessThan(vp - 1e-6);
  expect(vf).toBeLessThan(vp - 1e-6);
  expect(Math.abs(vb - (vj + vf - vp)) / vp).toBeLessThanOrEqual(1e-9);

  const [P, J, F, B] = [c.plain, c.joint, c.feature, c.both].map((b) => planesOf(boardBodies(b)));
  const inside = (bodies: Planes[], p: number[]) => bodies.some((h) => outside(h, p) < 0);
  const near = (p: number[]) => [P, J, F, B].some((bodies) => bodies!.some((h) => Math.abs(outside(h, p)) <= 1e-6));
  const whole: Region = { length: [0, c.plain.length], width: [0, c.plain.width], thickness: [0, c.plain.thickness] };
  const bad: string[] = [];
  const check = (r: Region) => {
    let n = 0, seenJoint = 0, seenFeature = 0;
    for (const p of grid(r)) {
      if (near(p)) continue;
      n += 1;
      const inP = inside(P!, p), inJ = inside(J!, p), inF = inside(F!, p), inB = inside(B!, p);
      if (inP && !inJ) seenJoint += 1;
      if (inP && !inF) seenFeature += 1;
      if (inB !== (inJ && inF)) bad.push(`(${p.join(', ')}): both ${inB}, joint ${inJ}, feature ${inF}`);
    }
    return { n, seenJoint, seenFeature };
  };
  const all = check(whole);
  expect(all.n).toBeGreaterThan(600);
  let seenFeature = all.seenFeature;
  for (const z of jointZones(c.joint)) {
    const r = check(z);
    expect(r.n).toBeGreaterThan(300);
    expect(r.seenJoint).toBeGreaterThan(0);
    seenFeature += r.seenFeature;
  }
  expect(seenFeature).toBeGreaterThan(0);
  expect(bad).toEqual([]);

  const { triangles, unmatched } = unmatchedEdges(c.both);
  expect(triangles).toBeGreaterThan(0);
  expect(unmatched).toBe(0);
}

/**
 * The KEPT-overlap oracle (joints on featured parts spec §4.2, Task 6, the controller's ruling): a feature a later edit (a
 * resize, a stretch) brought INTO a joint's zone, so the joint's waste and the feature's waste OVERLAP. The definition is the
 * same as `expectIntersection`'s (`both` = joint ∩ feature), but its volume clause is NOT asserted here: `vb = vj + vf − vp`
 * is inclusion–exclusion with `vol(joint ∪ feature) = vp`, true only when the two wastes are disjoint (every admitted pairing)
 * and false BY CONSTRUCTION on a kept overlap (the gap is exactly vol(waste_J ∩ waste_F)). So, instead:
 * - points on a 41 × 41 × 41 grid AIMED at the overlap (`overlap`, part-local), plus the 9³ whole-part grid, skipping any
 *   point within 1e-6 of a boundary of any of the four parts' bodies: `inside(both) === inside(joint) && inside(feature)`
 *   everywhere (0 bad), and the aimed grid must sample points inside BOTH wastes (> 0), or it would be vacuous (the stock 9³
 *   grids sample none on these cases);
 * - the mesh `both` draws is watertight (`unmatchedEdges`);
 * - every `boardEdges(both)` segment lies on the surface (`expectEdgesOnSurface`).
 * A kept overlap's profile need not be swept (a straight stopped profile's run-out is a view curve), so no swept premise.
 */
export function expectKeptOverlap(c: FeaturedCase, overlap: Region) {
  expect(builtDovetails(c.both)).toHaveLength(c.both.dovetails?.length ?? 0);
  if (!c.joint.dovetails) expect(fingerSets(c.joint)).toHaveLength(1);
  const [P, J, F, B] = [c.plain, c.joint, c.feature, c.both].map((b) => planesOf(boardBodies(b)));
  const inside = (bodies: Planes[], p: number[]) => bodies.some((h) => outside(h, p) < 0);
  const near = (p: number[]) => [P, J, F, B].some((bodies) => bodies!.some((h) => Math.abs(outside(h, p)) <= 1e-6));
  const whole: Region = { length: [0, c.plain.length], width: [0, c.plain.width], thickness: [0, c.plain.thickness] };
  const bad: string[] = [];
  let inBothWastes = 0;
  for (const [r, n, aimed] of [[overlap, 41, true], [whole, 9, false]] as const) {
    for (const p of grid(r, n)) {
      if (near(p)) continue;
      const inP = inside(P!, p), inJ = inside(J!, p), inF = inside(F!, p), inB = inside(B!, p);
      if (aimed && inP && !inJ && !inF) inBothWastes += 1;
      if (inB !== (inJ && inF)) bad.push(`(${p.join(', ')}): both ${inB}, joint ${inJ}, feature ${inF}`);
    }
  }
  expect(inBothWastes).toBeGreaterThan(0);
  expect(bad.slice(0, 20)).toEqual([]);
  const { triangles, unmatched } = unmatchedEdges(c.both);
  expect(triangles).toBeGreaterThan(0);
  expect(unmatched).toBe(0);
  expectEdgesOnSurface(c);
}

/** curvesWatertight.test.ts's check, restated (a test module is never imported): every DIRECTED edge of every triangle,
 *  at the Float32 numbers the GPU receives, matched by as many copies of its reverse. */
export function unmatchedEdges(board: Board): { triangles: number; unmatched: number } {
  const { bodies, holes } = partGeometry(board);
  const count = new Map<string, number>();
  let triangles = 0;
  for (const body of bodies) expect(drawsAsBox(board, body, holes)).toBe(false);
  const meshes = shapedPart(geometryBoard(board)) ? [partMesh(board, bodies, holes).positions] : bodies.map((body) => bodyMesh(board, body, holes, bodies).positions);
  const h = holesMesh(board, holes, bodies, stockChecks(board));
  if (h) meshes.push(h.positions);
  for (const p of meshes) {
    const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
    for (let t = 0; t < p.length / 9; t += 1) {
      triangles += 1;
      const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
      for (let e = 0; e < 3; e += 1) {
        const edge = `${k[e]}|${k[(e + 1) % 3]}`;
        count.set(edge, (count.get(edge) ?? 0) + 1);
      }
    }
  }
  let unmatched = 0;
  for (const [edge, n] of count) {
    const [a, b] = edge.split('|');
    if ((count.get(`${b}|${a}`) ?? 0) !== n) unmatched += 1;
  }
  return { triangles, unmatched };
}

// ---- Edges (inv 16) -----------------------------------------------------------------------------------------------

/** Every `boardEdges(both)` segment lies on the surface: each endpoint on the CLOSED boundary of some body of `both` (every
 *  face plane of that body at most 1e-9 outside, one within 1e-9). */
export function expectEdgesOnSurface(c: FeaturedCase) {
  const bodies = planesOf(boardBodies(c.both));
  const edges = boardEdges(c.both);
  expect(edges.length).toBeGreaterThan(0);
  const off = edges.flatMap((s) => s.map(vec)).filter((p) => !bodies.some((h) => Math.abs(outside(h, p)) <= 1e-9));
  expect(off).toEqual([]);
}

/** Distance from `p` to the segment `s`. */
function toSegment(p: readonly number[], s: Segment): number {
  const a = vec(s[0]), b = vec(s[1]);
  const ab = [0, 1, 2].map((i) => b[i]! - a[i]!), ap = [0, 1, 2].map((i) => p[i]! - a[i]!);
  const L = ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2;
  const t = L === 0 ? 0 : Math.max(0, Math.min(1, (ab[0]! * ap[0]! + ab[1]! * ap[1]! + ab[2]! * ap[2]!) / L));
  return Math.hypot(...[0, 1, 2].map((i) => a[i]! + t * ab[i]! - p[i]!));
}

/** The edges a feature draws into the joint (empty when it draws none): each `boardEdges(both)` segment whose MIDPOINT lies
 *  strictly (more than 1e-9 on every dimension) inside an effective zone (`effectiveZones`) and which is off every joint-only
 *  edge (`boardEdges(joint)`: both endpoints within 1e-9 of one). A segment is judged by its midpoint alone: one that crosses
 *  into a zone with its midpoint outside is not seen. */
export function featureEdgesInZone(c: FeaturedCase): string[] {
  const jointEdges = boardEdges(c.joint);
  const zones = effectiveZones(c.joint);
  const stray: string[] = [];
  for (const s of boardEdges(c.both)) {
    const m = [0, 1, 2].map((i) => (vec(s[0])[i]! + vec(s[1])[i]!) / 2);
    if (!zones.some((z) => DIMS.every((x, i) => m[i]! > z[x][0] + 1e-9 && m[i]! < z[x][1] - 1e-9))) continue;
    if (!jointEdges.some((j) => toSegment(vec(s[0]), j) <= 1e-9 && toSegment(vec(s[1]), j) <= 1e-9)) stray.push(JSON.stringify(s));
  }
  return stray;
}

/** The control for `featureEdgesInZone` (NOT an admitted pairing): case 1 with its roundover loop on the INSIDE face
 *  (face min), where the sockets are — the edge check must see it. */
export function insideFaceControl(): FeaturedCase {
  const c = halfBlindFront();
  const inside = (b: Board): Board => ({ ...b, profiles: b.profiles.map((p) => ({ ...p, face: 'min' as const })) });
  return { name: 'control: case 1 with the loop on the inside face', plain: c.plain, joint: c.joint, feature: inside(c.feature), both: inside(c.both) };
}

/** Case 8's premise: the upright part mirrors along width, its J. */
export const mirrorsAlongJ = (b: Board) => mirrorDim(b) === 'width';
