import { createBoard, defaultArch, defaultShelfPinRow, holeInStock, holeTouches, partGeometry, stockChecks } from '../document/document';
import type { BandType, Board, HoleRow, Mortise } from '../document/types';
import { BUILT_IN_BAND } from '../document/bandModel';
import type { V3 } from '../document/angleCuts';
import { geometryBoard, shapedPart } from '../document/profiles';
import { mortiseFaults, mortiseTouches, stepRoles } from '../document/mortises';
import { axisFrame, boardExtents, DIMENSION_ORDER, toWorldOffset } from '../document/geometry';
import { leans } from '../document/lean';
import { squareStoolLegs, stoolLegs } from '../document/stoolFixture';
import { tenonFaults } from '../document/roundTenons';
import { bodyMesh, boardUVSignature, drawsAsBox, faceTriangles, holesMesh, mortisesMesh, partMesh } from './grainTiling';
import { geometryKey } from '../document/bodies';
import { createHash } from 'node:crypto';

/**
 * A mortised part's mesh is WATERTIGHT (apron tenons spec §5.2; curvesWatertight.test.ts's criterion, inv 50): every
 * DIRECTED edge of every triangle, its vertices compared as the Float32 numbers the GPU receives, is matched by as many
 * copies of its reverse. The meshes are exactly what BoardMesh draws for the part: its bodies (each through bodyMesh, as
 * no mortised body draws as a box), its holes' mesh and its mortises' mesh (walls and bottom).
 */
function unmatchedEdges(board: Board): { triangles: number; unmatched: number; mortiseTriangles: number } {
  const { bodies, holes, mortises } = partGeometry(board);
  for (const body of bodies) expect(drawsAsBox(board, body, holes)).toBe(false);
  const meshes = shapedPart(geometryBoard(board)) ? [partMesh(board, bodies, holes).positions] : bodies.map((body) => bodyMesh(board, body, holes, bodies).positions);
  const h = holesMesh(board, holes, bodies, stockChecks(board));
  if (h) meshes.push(h.positions);
  const m = mortisesMesh(board, mortises, bodies);
  if (m) meshes.push(m.positions);
  const count = new Map<string, number>();
  let triangles = 0;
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
  return { triangles, unmatched, mortiseTriangles: m ? m.positions.length / 9 : 0 };
}

const square: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 2.5, acrossFrom: 'min', inset: 0.75, long: 2.5, short: 0.375, depth: 1 };
const post = createBoard({ id: 'P', name: 'Post', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', mortises: [square] });
// Two mortises from adjacent faces at different heights, and a pin row on the first face clear of its mortise.
const second: Mortise = { ...square, id: 'n', face: 'thickness', station: 6, long: 2 };
const pins: HoleRow = { id: 'r', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 3, count: 3, pitch: 2, acrossFrom: 'min', inset: 0.75 };
const busy = createBoard({ id: 'B', name: 'Busy', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', mortises: [square, second], holes: [pins] });
// The square-set stool leg (leaning, compound miters at both ends) with a tilted, twisted mortise near its top.
const twisted: Mortise = { id: 'w', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 2.5, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.375, depth: 0.75, tiltAlong: 0.1, tiltAcross: -0.15, twist: 0.2 };
const leg0 = squareStoolLegs()[0]!;
const leg = { ...leg0, mortises: [twisted] };

// A SHAPED part (round tenons spec §7: the tenon's waste is view curves): the staked stool's leg with a round tenon into the
// seat at its top and a mortise below the shoulder, through the curved path (conformedTriangles → faceTriangles).
const tenoned = { ...stoolLegs()[0]!, tenons: [{ id: 't', end: 'max' as const, diameter: 1, length: 1.5 }], mortises: [{ ...square, station: 4, long: 2 }] };

// Review fix 1: the same leg with a 1/4" pin on the mortised face too (each alone was clean; together they leaked 5 edges).
const pinBeside: HoleRow = { id: 'p', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'max', station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 };
const tenonedPinned = { ...tenoned, mortises: [{ ...square, station: 7, long: 2 }], holes: [pinBeside] };
// The reviewer's caveat: a split arch (its broad faces cut into strips) with a bore straddling a strip seam AND a mortise on the
// same plane, also straddling the strips. The plane is merged with both as holes.
const apron = { length: 30, width: 5, thickness: 0.75 };
const pinRow: HoleRow = { id: 'o', ...defaultShelfPinRow(createBoard(apron))!, count: 1, station: 15 };
const archMortise: Mortise = { id: 'am', face: pinRow.face, from: pinRow.from, along: 'length', alongFrom: 'min', station: 9, acrossFrom: pinRow.acrossFrom, inset: pinRow.inset, long: 2, short: 0.25, depth: 0.375 };
const arched = createBoard({ id: 'AR', ...apron, curves: [{ id: 'a', ...defaultArch(apron)! }], holes: [pinRow], mortises: [archMortise] });
const archedAlone = createBoard({ id: 'AM', ...apron, curves: [{ id: 'a', ...defaultArch(apron)! }], mortises: [archMortise] });

// fu 451: a flat panel's top with a mortise and a row raked 0.3 ACROSS at pitch 0.64 (5/8" rings 0.015 apart, their discs
// overlapping): the face goes through mortisedFace, which judges the tilted pair on its drawn rings.
const rakedRow: HoleRow = { id: 'k', face: 'thickness', from: 'max', diameter: 0.625, depth: 'through', along: 'length', alongFrom: 'min', station: 5, count: 3, pitch: 0.64, acrossFrom: 'min', inset: 3, tiltAcross: 0.3 };
const panelMortise: Mortise = { id: 'pm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 15, acrossFrom: 'min', inset: 3, long: 2, short: 0.375, depth: 0.75 };
const rakedMortised = createBoard({ id: 'RM', length: 20, width: 10, thickness: 1.5, holes: [rakedRow], mortises: [panelMortise] });

const cases: [string, Board][] = [
  ['a square mortise on a post', post],
  ['two mortises and a pin row on one post', busy],
  ['a tilted, twisted mortise on a leaning stool leg', leg],
  ['a mortise below a round tenon\'s shoulder on a leaning leg (a shaped part)', tenoned],
  ['a mortise and a pin on one face of a round-tenoned leg (review fix 1)', tenonedPinned],
  ['a mortise and a seam-straddling bore on a split arch\'s broad face', arched],
  ['a mortise alone straddling a split arch\'s strips', archedAlone],
  ['a mortise and a raked row whose discs overlap and rings do not, on one flat face (fu 451)', rakedMortised],
];

describe('a mortised part\'s mesh is watertight (every directed edge matched, exact at Float32)', () => {
  it('the fixtures are what they claim: clean mortises, the leg leaning with compound end cuts', () => {
    for (const [, b] of cases) for (const m of b.mortises!) expect(mortiseFaults(b, m), m.id).toEqual([]);
    expect(leans(leg)).toBe(true);
    expect(tenonFaults(tenoned, tenoned.tenons[0]!)).toEqual([]);
    expect(shapedPart(geometryBoard(tenoned))).toBe(true);
    for (const b of [tenonedPinned, arched]) for (const h of partGeometry(b).holes) expect(holeInStock(b, h, stockChecks(b))).toBe(true);
    // The arch's mortise mouth and its bore each cross faces of more than one body (strips).
    const g = partGeometry(arched);
    expect(g.bodies.filter((body) => body.faces.some((f) => mortiseTouches(g.mortises[0]!, f.verts))).length).toBeGreaterThan(1);
    expect(g.bodies.filter((body) => body.faces.some((f) => holeTouches(g.holes[0]!, f.verts))).length).toBeGreaterThan(1);
    expect(leg.angleCuts.some((c) => c.across !== undefined)).toBe(true);
  });
  it.each(cases)('%s', (_name, board) => {
    const { triangles, unmatched, mortiseTriangles } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    // Four walls and a bottom per mortise, two triangles each.
    expect(mortiseTriangles).toBe(10 * board.mortises!.length);
    expect(unmatched).toBe(0);
  });
  // A THROUGH mortise (through-tenons spec §7.2): no bottom polygon; the exit plane's face is opened by the prism as the entry's.
  const thr = (m: Mortise): Mortise => { const { depth: _d, ...rest } = m; return { ...rest, through: true }; };
  const throughPost = { ...post, mortises: [thr(square)] };
  const throughLeg = { ...leg0, mortises: [thr(twisted)] };
  const throughArch = { ...archedAlone, mortises: [thr(archMortise)] };
  const throughCases: [string, Board][] = [
    ['a square through mortise on a post', throughPost],
    ['a tilted, twisted through mortise on a leaning stool leg', throughLeg],
    ['a through mortise on a split arch', throughArch],
    ['a through mortise and a pin row on one post', { ...busy, mortises: [thr(square), second] }],
  ];
  it.each(throughCases)('%s: a tunnel, watertight, no face inside the mouth on either plane', (_n, board) => {
    for (const m of board.mortises!) expect(mortiseFaults(board, m), m.id).toEqual([]);
    const { triangles, unmatched, mortiseTriangles } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    // Four walls (two triangles each) per through mortise; a blind one adds its bottom's two.
    const blind = board.mortises!.filter((m) => !m.through).length;
    expect(mortiseTriangles).toBe(8 * board.mortises!.length + 2 * blind);
    expect(unmatched).toBe(0);
  });
  // A FLARED mortise (flared mortises spec M4, fu 750, fu 753): a frustum, its far ring longer than its mouth.
  const flare = (m: Mortise): Mortise => ({ ...m, flare: 0.125 });
  const flaredCases: [string, Board][] = [
    ['blind on a post', { ...post, mortises: [flare(square)] }],
    ['through on a post', { ...post, mortises: [flare(thr(square))] }],
    ['blind, tilted and twisted on a leaning stool leg', { ...leg0, mortises: [flare(twisted)] }],
    ['through, tilted and twisted on a leaning stool leg', { ...leg0, mortises: [flare(thr(twisted))] }],
    ['through on a split arch', { ...archedAlone, mortises: [flare(thr(archMortise))] }],
    ['blind, beside another and a pin row', { ...busy, mortises: [flare(square), second] }],
    ['below a round tenon on a shaped leg', { ...tenoned, mortises: [flare(thr({ ...square, station: 7, long: 2 }))] }],
  ];
  it.each(flaredCases)('flared, %s: watertight', (_n, board) => {
    for (const m of board.mortises!) expect(mortiseFaults(board, m), m.id).toEqual([]);
    const { triangles, unmatched, mortiseTriangles } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(mortiseTriangles).toBe(8 * board.mortises!.length + 2 * board.mortises!.filter((m) => !m.through).length);
    expect(unmatched).toBe(0);
  });
  it('a square through mortise leaves no body face triangle over either mouth (centred positions)', () => {
    const { bodies, holes, mortises } = partGeometry(throughPost);
    const ext = [16, 1.5, 1.5];
    const m = mortises[0]!;
    for (const ring of [m.mouth, m.bottom]) {
      const a = [0, 1, 2].find((k) => ring.every((p) => p[k] === ring[0]![k]))!;
      const lo = [0, 1, 2].map((k) => Math.min(...ring.map((p) => p[k]!)) - ext[k]! / 2);
      const hi = [0, 1, 2].map((k) => Math.max(...ring.map((p) => p[k]!)) - ext[k]! / 2);
      let over = 0;
      for (const body of bodies) {
        const p = bodyMesh(throughPost, body, holes, bodies).positions;
        for (let t = 0; t < p.length / 9; t += 1) {
          const c = [0, 1, 2].map((k) => (p[9 * t + k]! + p[9 * t + 3 + k]! + p[9 * t + 6 + k]!) / 3);
          const flat = [0, 3, 6].every((o) => Math.abs(p[9 * t + o + a]! - lo[a]!) < 1e-6);
          if (flat && [0, 1, 2].every((k) => k === a || (c[k]! > lo[k]! + 1e-6 && c[k]! < hi[k]! - 1e-6))) over += 1;
        }
      }
      expect(over).toBe(0);
    }
  });
  it('a mortise-free part draws as it did: boxes, and no mortise mesh', () => {
    const plain = createBoard({ length: 16, width: 1.5, thickness: 1.5, posture: 'upright' });
    const { bodies, holes, mortises } = partGeometry(plain);
    expect(mortises).toEqual([]);
    expect(bodies.every((b) => drawsAsBox(plain, b, holes))).toBe(true);
    expect(mortisesMesh(plain, mortises, bodies)).toBeNull();
  });
  it('the geometry key and the UV signature carry a mortise (inv 15), and only a mortised part\'s gains a term', () => {
    const { mortises: _m, ...bare } = post;
    expect(geometryKey(post)).not.toBe(geometryKey(bare));
    expect(geometryKey({ ...post, mortises: [{ ...square, depth: 0.9 }] })).not.toBe(geometryKey(post));
    expect(geometryKey({ ...post, mortises: [{ ...square, id: 'q' }] })).not.toBe(geometryKey(post));
    expect(boardUVSignature(post)).not.toBe(boardUVSignature(bare));
    expect(boardUVSignature({ ...post, mortises: [{ ...square, twist: 0.1 }] })).not.toBe(boardUVSignature(post));
    expect(geometryKey(bare)).not.toContain('mt:');
    expect(boardUVSignature(bare)).not.toContain('mt:');
  });
});

// ---- Haunched tenons chunk 2, Task 3: a STEPPED mortise (spec §4.3, §7.2) ----
describe('a stepped mortise\'s mesh is watertight (the step a second piece; the shared wall open over [0, haunchDepth])', () => {
  // `square` runs long = −length (alongFrom max): its `min` step points at the post's top (16), its `max` step at the foot.
  const step = (m: Mortise, haunchSide: 'min' | 'max', haunchLong: number, haunchDepth = 0.5): Mortise => ({ ...m, haunchSide, haunchLong, haunchDepth });
  const thr = (m: Mortise): Mortise => { const { depth: _d, ...rest } = m; return { ...rest, through: true }; };
  const legTop = { ...leg0, angleCuts: leg0.angleCuts.filter((c) => !(c.face === 'length' && c.from === 'max')) };
  const mitred = { ...post, angleCuts: [{ id: 'a', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'thickness' as const, alongFrom: 'min' as const, points: [[0, 0.25], [1.5, 0]] as [[number, number], [number, number]] }] };
  const cases: [string, Board, number][] = [
    // [name, board, the stepped mortise's own triangles]: a blind step inside the stock draws 9 quads (the main's far wall, two
    // L-shaped side walls as two quads each, the shared wall below the step's floor, the step's outer wall, both floors).
    ['a step toward the post\'s top, inside the stock', { ...post, mortises: [step(square, 'min', 0.5)] }, 18],
    ['a step toward the foot', { ...post, mortises: [step(square, 'max', 0.5)] }, 18],
    ['a stepped mortise beside a second mortise and a pin row', { ...busy, mortises: [step(square, 'min', 0.5), second] }, 18],
    ['a tilted, twisted stepped mortise on a leaning stool leg', { ...leg0, mortises: [step(twisted, 'max', 0.5, 0.4)] }, 18],
    ['a stepped mortise on a split arch', { ...archedAlone, mortises: [step(archMortise, 'max', 1, 0.25)] }, 18],
    // A through mortise's step is blind: no main floor.
    ['a THROUGH mortise with a step', { ...post, mortises: [step(thr(square), 'min', 0.5)] }, 16],
    // The step run out through the top end: its outer wall is the end face's opening (no wall there).
    ['a step run out FLUSH through the post\'s top', { ...post, mortises: [step(square, 'min', 1.25)] }, 16],
    ['a step OVERSHOOTING the post\'s top', { ...post, mortises: [step(square, 'min', 2)] }, 16],
    ['a through mortise\'s step run out through the top', { ...post, mortises: [step(thr(square), 'min', 2)] }, 14],
    ['a step run out through an END MITER', { ...mitred, mortises: [step(square, 'min', 2)] }, 16],
    ['a tilted, twisted step run out through a raked leg\'s unlevelled top', { ...legTop, mortises: [step(twisted, 'min', 1.75, 0.4)] }, 16],
  ];
  it('the fixtures are what they claim: fault-free, the run-out ones trimmed onto the end', () => {
    for (const [name, b] of cases) for (const m of b.mortises!) expect(mortiseFaults(b, m), `${name} ${m.id}`).toEqual([]);
    for (const [name, b] of cases.slice(6)) expect(partGeometry(b).mortises[0]!.haunch!.end, name).toBeDefined();
    for (const [name, b] of cases.slice(0, 6)) expect(partGeometry(b).mortises[0]!.haunch!.end, name).toBeUndefined();
  });
  it.each(cases)('%s', (_name, board, own) => {
    const { triangles, unmatched, mortiseTriangles } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    const others = board.mortises!.slice(1).reduce((n, m) => n + (m.through ? 8 : 10), 0);
    expect(mortiseTriangles).toBe(own + others);
    expect(unmatched).toBe(0);
  });
  it('no body face over the step\'s mouth, and no mortise wall on the shared plane above the step\'s floor', () => {
    const b = { ...post, mortises: [step(square, 'min', 0.5)] };
    const { bodies, holes, mortises } = partGeometry(b);
    const s = mortises[0]!;
    const h = s.haunch!;
    // Board-local → the meshes' (centred, world-axis) positions: the meshes' own mapping (axisFrame, toWorldOffset).
    const frame = axisFrame(b);
    const ext = boardExtents(b);
    const W = (p: readonly number[]) => [0, 1, 2].map((j) => toWorldOffset(b, j, p[DIMENSION_ORDER.indexOf(frame[j]!.dim)]!, frame) - ext[j]! / 2);
    const tris = (p: Float32Array) => Array.from({ length: p.length / 9 }, (_, t) => [0, 3, 6].map((o) => [p[9 * t + o]!, p[9 * t + o + 1]!, p[9 * t + o + 2]!]));
    // The step's mouth, in mesh terms: the axis it is flat on, and its box on the other two.
    const ws = h.mouth.map(W);
    const a = [0, 1, 2].find((k) => ws.every((q) => Math.abs(q[k]! - ws[0]![k]!) < 1e-9))!;
    const lo = [0, 1, 2].map((k) => Math.min(...ws.map((q) => q[k]!)));
    const hi = [0, 1, 2].map((k) => Math.max(...ws.map((q) => q[k]!)));
    let over = 0;
    let onFace = 0;
    for (const body of bodies) {
      for (const t of tris(bodyMesh(b, body, holes, bodies).positions)) {
        if (!t.every((q) => Math.abs(q[a]! - lo[a]!) < 1e-6)) continue;
        onFace += 1;
        const c = [0, 1, 2].map((k) => (t[0]![k]! + t[1]![k]! + t[2]![k]!) / 3);
        if ([0, 1, 2].every((k) => k === a || (c[k]! > lo[k]! + 1e-6 && c[k]! < hi[k]! - 1e-6))) over += 1;
      }
    }
    expect(onFace).toBeGreaterThan(0);
    expect(over).toBe(0);
    // The shared plane (the main's end the step opens): no mortise triangle on it with its centroid above the step's floor,
    // and the main's end wall below the floor (two triangles) on it.
    const { shared } = stepRoles(s, false)!;
    const J = [s.mouth[shared]!, s.mouth[(shared + 1) % 4]!].map(W);
    const ax = [0, 1, 2].find((k) => k !== a && Math.abs(J[0]![k]! - J[1]![k]!) < 1e-9 && Math.abs(W(s.bottom[shared]!)[k]! - J[0]![k]!) < 1e-9)!;
    const floor = W(h.bottom[0]!)[a]!;
    let above = 0;
    let below = 0;
    for (const t of tris(mortisesMesh(b, mortises, bodies)!.positions)) {
      if (!t.every((q) => Math.abs(q[ax]! - J[0]![ax]!) < 1e-6)) continue;
      const c = (t[0]![a]! + t[1]![a]! + t[2]![a]!) / 3;
      if (Math.abs(c - lo[a]!) < Math.abs(floor - lo[a]!)) above += 1; else below += 1;
    }
    expect(above).toBe(0);
    expect(below).toBe(2);
  });
  it('a FAULTED stepped mortise (its step out through a side): the entry face loses both mouths, the step\'s clipped to it', () => {
    // Across the post's 1.5" thickness on its width-min face: the main 0.5 long, the step 0.6 past it, out through thickness max.
    const m: Mortise = { id: 'f', face: 'width', from: 'min', along: 'thickness', alongFrom: 'min', station: 0.75, acrossFrom: 'min', inset: 8, long: 0.5, short: 0.25, depth: 1, haunchSide: 'max', haunchLong: 0.6, haunchDepth: 0.5 };
    const b = { ...post, mortises: [m] };
    expect(mortiseFaults(b, m)).toEqual(['off-flat', 'breaks-out']);
    const { bodies, mortises } = partGeometry(b);
    const face = bodies.flatMap((body) => body.faces).find((f) => f.n[1] === -1 && f.verts.every((p) => p[1] === 0))!;
    const area = (t: V3[]) => { const u = [t[1]![0] - t[0]![0], t[1]![1] - t[0]![1], t[1]![2] - t[0]![2]]; const w = [t[2]![0] - t[0]![0], t[2]![1] - t[0]![1], t[2]![2] - t[0]![2]]; return Math.hypot(u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!) / 2; };
    // 16 × 1.5, less the main mouth (0.5 × 0.25) and the step's within the face (1.5 − 1.0 = 0.5 × 0.25).
    expect(faceTriangles(face, [], mortises).reduce((s, t) => s + area(t), 0)).toBeCloseTo(24 - 0.125 - 0.125, 6);
  });
  it('the UV signature and the geometry key carry the step (inv 15)', () => {
    const a = { ...post, mortises: [step(square, 'min', 0.5)] };
    expect(boardUVSignature(a)).not.toBe(boardUVSignature(post));
    expect(boardUVSignature({ ...post, mortises: [step(square, 'min', 0.75)] })).not.toBe(boardUVSignature(a));
    expect(geometryKey({ ...post, mortises: [step(square, 'max', 0.5)] })).not.toBe(geometryKey(a));
  });
});

describe('a FAULTED mortise draws watertight too (fu 878 G-d; inv 50 makes no exception)', () => {
  it('an arched apron\'s broad-face mortise, faulted `off-flat` by a solid edging, closes with no open edge', () => {
    const apron = { length: 30, width: 5, thickness: 0.75 };
    const mt: Mortise = { id: 'm', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 9, acrossFrom: 'max', inset: 0.5, long: 2, short: 0.25, depth: 0.375 };
    const solid: BandType = { id: 'mp', name: 'Maple edging', kind: 'solid', thickness: 0.5, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
    const types: BandType[] = [BUILT_IN_BAND, solid];
    const b: Board = { ...createBoard({ id: 'B', ...apron, curves: [{ id: 'a', ...defaultArch(apron)! }], mortises: [mt] }), bands: [{ side: { across: 'width', from: 'max' }, type: 'mp' }] };
    expect(mortiseFaults(b, mt, types)).toEqual(['off-flat']);
    const { bodies, holes, mortises } = partGeometry(b);
    const meshes = [partMesh(b, bodies, holes, { bandTypes: types }).positions];
    const m = mortisesMesh(b, mortises, bodies, types);
    if (m) meshes.push(m.positions);
    const count = new Map<string, number>();
    for (const p of meshes) {
      const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
      for (let t = 0; t < p.length / 9; t += 1) for (let e = 0; e < 3; e += 1) {
        const edge = `${key(3 * t + e)}|${key(3 * t + ((e + 1) % 3))}`;
        count.set(edge, (count.get(edge) ?? 0) + 1);
      }
    }
    const open = [...count].filter(([edge, n]) => { const [x, y] = edge.split('|'); return (count.get(`${y}|${x}`) ?? 0) !== n; });
    expect(open).toHaveLength(0);
  });
});

/*
 * Round-ended mortises Task 3 (spec §6, fu 898): a round mortise's mouth is a stadium hole, its walls one quad per ring edge, its floor
 * the stadium; a through one opens a stadium exit (exitShape carries the rings). Square meshes byte for byte (hashes captured on master).
 */
describe('a round-ended mortise\'s mesh (fu 898)', () => {
  const RING = 2 * (24 + 1);
  const round = (m: Mortise): Mortise => ({ ...m, ends: 'round' });
  const thr = (m: Mortise): Mortise => { const { depth: _d, ...rest } = m; return { ...rest, through: true }; };
  const hashOf = (b: Board) => {
    const { bodies, holes, mortises } = partGeometry(b);
    const h = createHash('sha256');
    for (const body of bodies) h.update(Buffer.from(bodyMesh(b, body, holes, bodies).positions.buffer));
    h.update(Buffer.from(mortisesMesh(b, mortises, bodies)!.positions.buffer));
    return h.digest('hex');
  };
  it('byte for byte: square mortises mesh exactly as on master', () => {
    expect(hashOf(post)).toBe('49701b3305228b98cf97225b2ae8a9cecfff508dd93ee83e754f6ac775cdf815');
    expect(hashOf(busy)).toBe('974ee61dbfa56d90926cf629d182118943825e20f1ffd7fdf4d304d256a2fab8');
  });
  const beside: HoleRow = { id: 'q', face: 'width', from: 'min', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'max', station: 4.25, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75 };
  const roundCases: [string, Board, number][] = [
    ['round blind mouth is watertight', { ...post, mortises: [round(square)] }, 1],
    ['round mouth beside a hole is watertight', { ...post, mortises: [round(square)], holes: [beside] }, 1],
    ['two round mortises on one face are watertight', { ...post, mortises: [round(square), round({ ...square, id: 'o', station: 7 })] }, 2],
    ['round and square mortises and a pin row on one post are watertight', { ...busy, mortises: [round(square), second] }, 1],
    ['a Domino mortise is round and watertight', { ...post, mortises: [{ ...square, domino: '8x40' }] }, 1],
    ['a round mortise straddling a split arch\'s strips (the merged-plane path) is watertight', { ...archedAlone, mortises: [round(archMortise)] }, 1],
    ['a round mortise and a seam-straddling bore on a split arch are watertight', { ...arched, mortises: [round(archMortise)] }, 1],
  ];
  it.each(roundCases)('%s', (_n, board, nRound) => {
    for (const m of board.mortises!) expect(mortiseFaults(board, m), m.id).toEqual([]);
    for (const h of partGeometry(board).holes) expect(holeInStock(board, h, stockChecks(board))).toBe(true);
    const { triangles, unmatched, mortiseTriangles } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    // A round blind mortise: one wall quad per ring edge (2 triangles each) and its floor fanned (RING − 2); a square one 10.
    expect(mortiseTriangles).toBe(nRound * (2 * RING + RING - 2) + 10 * (board.mortises!.length - nRound));
    expect(unmatched).toBe(0);
  });
  it.each([[0.3, 2.5], [0.7, 0.8], [0.55, 2.5], [0.8, 2.5]])('a square-section round mortise (%d at %d) is watertight (final review I1)', (d, station) => {
    const m: Mortise = { id: 'q', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station, acrossFrom: 'min', inset: 0.75, long: d, short: d, depth: 0.5, ends: 'round' };
    const board = { ...post, mortises: [m] };
    expect(mortiseFaults(board, m)).toEqual([]);
    expect(unmatchedEdges(board).unmatched).toBe(0);
  });
  it.each([
    ['a post (per-face path)', { ...post, mortises: [thr(round(square))] }],
    ['a split arch (the merged-plane path, through exitShape)', { ...archedAlone, mortises: [thr(round(archMortise))] }],
  ] as [string, Board][])('through round exit is a stadium on %s: watertight, the rectangle corners are wood, the centre open', (_n, board) => {
    expect(mortiseFaults(board, board.mortises![0]!)).toEqual([]);
    const { unmatched, mortiseTriangles } = unmatchedEdges(board);
    expect(unmatched).toBe(0);
    expect(mortiseTriangles).toBe(2 * RING);
    const { bodies, holes, mortises } = partGeometry(board);
    // Board-local → the meshes' (centred, world-axis) positions: the meshes' own mapping (axisFrame, toWorldOffset).
    const frame = axisFrame(board);
    const ext = boardExtents(board);
    const W = (p: readonly number[]) => [0, 1, 2].map((j) => toWorldOffset(board, j, p[DIMENSION_ORDER.indexOf(frame[j]!.dim)]!, frame) - ext[j]! / 2);
    const tris = bodies.flatMap((body) => { const p = bodyMesh(board, body, holes, bodies).positions; return Array.from({ length: p.length / 9 }, (_, t) => [0, 3, 6].map((o) => [p[9 * t + o]!, p[9 * t + o + 1]!, p[9 * t + o + 2]!])); });
    const m = mortises[0]!;
    for (const ring of [m.mouth, m.bottom]) {
      const wr = ring.map(W);
      const a = [0, 1, 2].find((k) => wr.every((p) => Math.abs(p[k]! - wr[0]![k]!) < 1e-9))!;
      const [u, v] = [0, 1, 2].filter((k) => k !== a) as [number, number];
      /** Whether a body triangle on the ring's plane contains the board-local point `q` (closed). */
      const covered = (q: number[]) => {
        const x = W(q);
        return tris.some((t) => {
          if (!t.every((p) => Math.abs(p[a]! - wr[0]![a]!) < 1e-6)) return false;
          const s2 = (p1: number[], p2: number[]) => (p2[u]! - p1[u]!) * (x[v]! - p1[v]!) - (p2[v]! - p1[v]!) * (x[u]! - p1[u]!);
          const d = [s2(t[0]!, t[1]!), s2(t[1]!, t[2]!), s2(t[2]!, t[0]!)];
          return d.every((z) => z >= -1e-9) || d.every((z) => z <= 1e-9);
        });
      };
      // A point just inside the rectangle's corner, outside the stadium: wood. The centre: open. Plain wood far along: wood.
      const c = [0, 1, 2].map((k) => (ring[0]![k]! + ring[2]![k]!) / 2);
      const nearCorner = [0, 1, 2].map((k) => ring[0]![k]! + 0.01 * (c[k]! - ring[0]![k]!));
      expect(covered([3.3, c[1]!, c[2]!])).toBe(true);
      expect(covered(nearCorner)).toBe(true);
      expect(covered(c)).toBe(false);
    }
  });
});
