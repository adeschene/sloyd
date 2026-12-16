import { clipPolygon, createBoard, defaultProfile, PROFILE_EDGES, holePrism, holeRing, defaultArch, defaultBow, defaultHingeCup, defaultNotch, defaultShelfPinRow, holeFaults, holeInStock, holePieces, holeTouches, partGeometry, sectionCaps, stockChecks } from '../document/document';
import { curvePlan } from '../document/curves';
import { profileCurve } from '../document/profiles';
import type { Board, CurveCut, Hole, HoleRow, V3 } from '../document/document';
import type { ProfileCut, ProfileEnd, ProfileKind } from '../document/types';
import { canonicalRun, geometryBoard, profileFaults, shapedPart } from '../document/profiles';
import { spanOf } from '../document/curves';
import { runoutReach } from '../document/runout';
import { capFill } from './capFill';
import { bodyMesh, drawsAsBox, holeMesh, holesMesh, partMesh } from './grainTiling';
import { axisFrame, boardExtents, DIMENSION_ORDER, toWorldOffset } from '../document/document';
import { camFloorCase, camGroove, camLoop, DIP_MIN, headsMeet, holeRims, mm, pieceRole } from '../document/holes';
import { BOLT, CAM, camPart, hafele } from '../document/camBoltFixtures';
import { ARCH } from '../document/curveFixtures';
import { chamferCut } from '../document/angleCuts';
import { builtSwept, sweptStops } from '../document/sweep';
import { mirrorPart } from '../document/frames';
import { defaultHole, defaultCamLock } from '../document/holes';
import { tenonFaults } from '../document/roundTenons';
import { stoolLegs } from '../document/stoolFixture';
import { HEADED_CASES } from '../document/meshCases';
import { apronArch, endToEnd, frontOnly, loop, notchEdge, topCorners, bowFront, chiralTwoSide, frontAndEnds, shortEnds, stationFrontToBack,
  stationFrontToRight, stationRightToBack, cornerGap, overlapCases, stopOnArch, stopOnCorner, stopOnNotch, twoSideSharp, wrapFour, wrapThree, zoneStop } from '../document/sweepFixtures';

/**
 * A curved part's mesh is WATERTIGHT (whole-branch review, finding 1): a SPLIT curve leaves its slices' faces meeting
 * at T-junctions (a slice's chord vertex on its neighbour's long edge), which cracked the arch's shadow and section cap.
 * The criterion is exact — no tolerance, which would hide a one-ulp crack: vertices are compared as the Float32 numbers
 * the GPU receives (the mesh's own Float32Array), and every DIRECTED edge of every triangle must be matched by as many
 * copies of its reverse. A box cell beside the slices is drawn through bodyMesh too (drawsAsBox is false for every body
 * of a curved part), so partMesh (every body's bodyMesh, one geometry) is exactly what BoardMesh draws, and with a holed
 * part the holes' mesh (holesMesh, one geometry) joins it: a bore's wall must meet the face around its mouth (fu 369).
 */
function unmatchedEdges(board: Board): { triangles: number; unmatched: number } {
  const { bodies, holes } = partGeometry(board);
  const count = new Map<string, number>();
  let triangles = 0;
  for (const body of bodies) expect(drawsAsBox(board, body, holes)).toBe(false);
  // Chunk c2 (stage 1): the one geometry BoardMesh draws. A flat holed part (angled holes Task 4) is not shaped: BoardMesh
  // draws each holed body through bodyMesh, so its bodies' meshes are what it draws.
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

const apron = { length: 30, width: 5, thickness: 0.75 };
const arch: CurveCut = { id: 'a', ...defaultArch(apron)! };
const notch: CurveCut = { id: 'n', ...defaultNotch(apron)! };
// The default Bow written at a 30" edge, on a part then lengthened to 36": span < edge, so the SPLIT path.
const bow: CurveCut = { id: 'b', ...defaultBow(apron) };
// curvesPerf's L-shaped notch: a non-convex waste, ear-clipped.
const notchL: CurveCut = {
  id: 'L', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [10, 0],
  segments: [
    { type: 'line', to: [16, 0] }, { type: 'line', to: [16, 1] }, { type: 'line', to: [12, 1] }, { type: 'line', to: [12, 2.5] },
    { type: 'arc', to: [10, 2.5], side: 'right', rise: 0.5 }, { type: 'line', to: [10, 0] },
  ],
};
// A dado clear of the arch (which ends at 27"): its cells beyond stay boxes, beside the arch's slices.
const dado = { id: 'c1', face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 28, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };

const cases: [string, Board][] = [
  ['the default Arch', createBoard({ ...apron, curves: [arch] })],
  ['the default Half-round notch', createBoard({ ...apron, curves: [notch] })],
  ['a Bow on a part lengthened past its span', createBoard({ ...apron, length: 36, curves: [bow] })],
  ['an L-shaped notch with one arc', createBoard({ ...apron, curves: [notchL] })],
  ['the Arch beside a dado (box cells next to the slices)', createBoard({ ...apron, curves: [arch], cuts: [dado] })],
];

describe('a curved part\'s mesh is watertight (every directed edge matched, exact at Float32)', () => {
  it('the fixtures are what they claim: split curves, and box cells beside the slices', () => {
    for (const [, b] of cases) for (const c of b.curves) expect(curvePlan(b, c)?.clip).toBe(false);
    const withDado = cases[4]![1];
    expect(partGeometry(withDado).bodies.some((body) => body.box !== null)).toBe(true);
    expect(partGeometry(withDado).bodies.some((body) => body.box === null)).toBe(true);
  });
  it.each(cases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  it('a part without curves still draws its plain cells as boxes', () => {
    const plain = createBoard({ ...apron, cuts: [dado] });
    const { bodies, holes } = partGeometry(plain);
    expect(bodies.every((body) => drawsAsBox(plain, body, holes))).toBe(true);
  });
});

// Edge profiles (edge profiles spec §4): a profile is a curve, so its part's mesh must close too.
const top = { length: 36, width: 20, thickness: 0.75 };
const shelf = { length: 36, width: 10, thickness: 0.75 };
const fourEdges = PROFILE_EDGES.filter((e) => e.vFrom === 'max').map((e, i): CurveCut => ({ id: `r${i}`, ...defaultProfile(top, 'roundover', e) }));
const profiled: [string, Board][] = [
  ['a top with the four-edge Roundover set', createBoard({ ...top, curves: fourEdges })],
  ['a shelf with an ogee on a long edge and a bead on an end', createBoard({ ...shelf, curves: [
    { id: 'o', ...defaultProfile(shelf, 'ogee') }, { id: 'b', ...defaultProfile(shelf, 'bead', { through: 'width', uFrom: 'max', vFrom: 'max' }) }] })],
  ['a cove', createBoard({ ...top, curves: [{ id: 'c', ...defaultProfile(top, 'cove') }] })],
  ['a thumbnail', createBoard({ ...top, curves: [{ id: 't', ...defaultProfile(top, 'thumbnail') }] })],
  ['a filleted ogee', createBoard({ ...top, curves: [{ id: 'f', ...profileCurve({ through: 'length', uFrom: 'max', vFrom: 'max', kind: 'ogee', facing: 'v', size: 0.5, fillet: 0.0625 }) }] })],
  // Final review F3: the four-edge sets that split, two through axes meeting at four corners.
  ...(['cove', 'bead', 'ogee'] as const).map((kind): [string, Board] => [`a top with the four-edge ${kind} set`,
    createBoard({ ...top, curves: PROFILE_EDGES.filter((e) => e.vFrom === 'max').map((e, i): CurveCut => ({ id: `${kind}${i}`, ...defaultProfile(top, kind, e) })) })]),
  ['a top with the four-edge filleted Roundover set', createBoard({ ...top, curves: PROFILE_EDGES.filter((e) => e.vFrom === 'max')
    .map((e, i): CurveCut => ({ id: `f${i}`, ...profileCurve({ ...e, kind: 'roundover', facing: 'v', size: 0.25, fillet: 0.0625 }) })) })],
];
describe('an edge-profiled part\'s mesh is watertight', () => {
  it.each(profiled)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
});

// Profile runs a2 (Task 5): a STOPPED profile's run-outs — sectors about the bit's axis, each a convex body, plus the accepted
// chord scraps (1e-7–2e-6 in³ bodies 0.2–0.5" past a stop) — must close against the band and the rest of the part too.
const stoppedShelf = { length: 30, width: 10, thickness: 0.75 };
const stoppedSizes: Record<'roundover' | 'cove' | 'ogee' | 'bead' | 'thumbnail', { size: number; fillet?: number; depth?: number }> = {
  roundover: { size: 0.25, fillet: 0 }, cove: { size: 0.375, fillet: 0 }, ogee: { size: 0.5, fillet: 0 },
  // Final fix F7: the kinds with straight revolved walls (a bead's quirk, a thumbnail's flat: lineNormals).
  bead: { size: 0.25, fillet: 0.0625 }, thumbnail: { size: 0.75, depth: 0.25 },
};
/** A shelf with one profile on the width-max side of the top face; `lo`/`hi` a station's distance from the length's min/max
 *  end, or null: out through that end. */
function stoppedBoard(kind: keyof typeof stoppedSizes, lo: number | null, hi: number | null, facing: 'face' | 'edge' = 'face', holes: HoleRow[] = []): Board {
  const side = { across: 'width' as const, from: 'max' as const };
  const start: ProfileEnd = lo === null ? { side, through: 'min' } : { side, from: 'min', at: lo };
  const end: ProfileEnd = hi === null ? { side: { ...side }, through: 'max' } : { side: { ...side }, from: 'max', at: hi };
  const p: ProfileCut = { id: 'p', face: 'max', kind: kind as ProfileKind, ...stoppedSizes[kind], facing, run: canonicalRun(stoppedShelf, 'max', { start, end }) };
  return createBoard({ ...stoppedShelf, profiles: [p], holes });
}
/** A small bore down into the top, in line with the band's waste (0.1" in from the width max side) and 0.3" past the
 *  roundover's run-out at the 27" stop (BEARING plus the section's widest s; P14). */
function clearBore(): HoleRow {
  const c = geometryBoard(stoppedBoard('roundover', 3, 3)).curves[0]!;
  const station = 27 + runoutReach(stoppedShelf, c) + 0.3;
  return { id: 'h', face: 'thickness', from: 'max', diameter: 0.0625, depth: 0.0625, along: 'length', alongFrom: 'min', station,
    count: 1, pitch: 0, acrossFrom: 'max', inset: 0.1 };
}
const stoppedCases: [string, Board, { stopLo: boolean; stopHi: boolean }][] = [
  ['a stopped roundover, 3..27', stoppedBoard('roundover', 3, 3), { stopLo: true, stopHi: true }],
  ['a stopped cove, 3..27', stoppedBoard('cove', 3, 3), { stopLo: true, stopHi: true }],
  ['a stopped ogee, 3..27', stoppedBoard('ogee', 3, 3), { stopLo: true, stopHi: true }],
  ['a half-stopped roundover, through the min end..20', stoppedBoard('roundover', null, 10), { stopLo: false, stopHi: true }],
  ['a roundover stopped 0.1" in from each end (the run-outs leave the part)', stoppedBoard('roundover', 0.1, 0.1), { stopLo: true, stopHi: true }],
  // Final fix F7.
  ['a stopped bead, facing the face, 3..27', stoppedBoard('bead', 3, 3, 'face'), { stopLo: true, stopHi: true }],
  ['a stopped bead, facing the edge, 3..27', stoppedBoard('bead', 3, 3, 'edge'), { stopLo: true, stopHi: true }],
  ['a stopped thumbnail, facing the face, 3..27', stoppedBoard('thumbnail', 3, 3, 'face'), { stopLo: true, stopHi: true }],
  ['a stopped thumbnail, facing the edge, 3..27', stoppedBoard('thumbnail', 3, 3, 'edge'), { stopLo: true, stopHi: true }],
  ['a stopped roundover with a bore 0.3" clear of its run-out', stoppedBoard('roundover', 3, 3, 'face', [clearBore()]), { stopLo: true, stopHi: true }],
];
describe('a stopped profile\'s mesh is watertight, run-outs and chord scraps included (profile runs a2)', () => {
  it.each(stoppedCases)('%s', (_name, board, stops) => {
    const c = geometryBoard(board).curves[0]!;
    expect(spanOf(c)).toMatchObject(stops);
    expect(partGeometry(board).bodies.some((body) => body.faces.some((f) => f.runout !== undefined))).toBe(true);
    // A holed row is what it claims: its bore is clean (no fault), in the stock beside the run-out.
    for (const h of partGeometry(board).holes) expect(holeInStock(board, h, stockChecks(board))).toBe(true);
    if (board.holes.length > 0) expect(holeFaults(board, board.holes[0]!)).toEqual([]);
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
});

// Round tenons (spec §7): a tenon's waste is two square-stopped view curves round the end; the mesh must close on the
// shoulder, round the tenon and across the tip — a square end, a mitered tip, and a levelled leaning leg (its end miters).
const tenonLeg = { length: 28, width: 1.75, thickness: 1.75 };
const tenon = (end: 'min' | 'max' = 'max') => ({ id: `t-${end}`, end, diameter: 1, length: 1.5 });
const tipMiter = { id: 'm', kind: 'miter' as const, face: 'length' as const, from: 'max' as const, along: 'width' as const, alongFrom: 'min' as const, points: [[0, 0.1], [1.75, 0.4]] as [[number, number], [number, number]] };
const tenonCases: [string, Board][] = [
  ['a round tenon on a square end', createBoard({ ...tenonLeg, tenons: [tenon()] })],
  ['round tenons on both ends', createBoard({ ...tenonLeg, tenons: [tenon('min'), tenon('max')] })],
  ['a round tenon with a mitered tip', createBoard({ ...tenonLeg, angleCuts: [tipMiter], tenons: [tenon()] })],
  ['a round tenon on a levelled leaning leg', { ...stoolLegs()[0]!, tenons: [tenon()] }],
];
describe('a round-tenoned part\'s mesh is watertight (round tenons spec §7)', () => {
  it.each(tenonCases)('%s', (_name, board) => {
    // The fixture is what it claims: every tenon fault-free, so it builds.
    for (const t of board.tenons!) expect(tenonFaults(board, t)).toEqual([]);
    expect(geometryBoard(board).curves.filter((c) => spanOf(c)?.square)).toHaveLength(2 * board.tenons!.length);
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  it('the leaning fixture leans', () => {
    expect(tenonCases[3]![1].lean).toBeDefined();
  });
});

/** The cap's fill: every triangle edge is matched by its reverse or lies ON the cap's outline (the union boundary). */
function capCracks(board: Board, axis: 'top' | 'front', at: number): number {
  const c = sectionCaps(board, { axis, at, flip: false })!;
  expect(c).not.toBeNull();
  const capN: V3 = [0, 0, 0];
  capN[axis === 'top' ? 1 : 2] = 1;
  // BoardMesh's own conform flag (a swept part with no curves — wrapThree, twoSideSharp — conforms too).
  const fill = Float32Array.from(capFill(c.pieces, capN, shapedPart(geometryBoard(board))));
  const key = (i: number) => `${fill[3 * i]},${fill[3 * i + 1]},${fill[3 * i + 2]}`;
  const pt = (i: number): V3 => [fill[3 * i]!, fill[3 * i + 1]!, fill[3 * i + 2]!];
  const count = new Map<string, number>();
  const ends = new Map<string, [V3, V3]>();
  for (let t = 0; t < fill.length / 9; t += 1) {
    for (let e = 0; e < 3; e += 1) {
      const i = 3 * t + e, j = 3 * t + (e + 1) % 3;
      const edge = `${key(i)}|${key(j)}`;
      count.set(edge, (count.get(edge) ?? 0) + 1);
      ends.set(edge, [pt(i), pt(j)]);
    }
  }
  const onOutline = (m: V3) => c.outline.some(([a, b]) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l2 = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
    const t = Math.max(0, Math.min(1, ((m[0] - a[0]) * d[0]! + (m[1] - a[1]) * d[1]! + (m[2] - a[2]) * d[2]!) / l2));
    return Math.hypot(m[0] - a[0] - t * d[0]!, m[1] - a[1] - t * d[1]!, m[2] - a[2] - t * d[2]!) <= 1e-5;
  });
  let cracks = 0;
  for (const [edge, n] of count) {
    const [a, b] = edge.split('|');
    if ((count.get(`${b}|${a}`) ?? 0) === n) continue;
    const [p, q] = ends.get(edge)!;
    if (!onOutline([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2])) cracks += 1;
  }
  return cracks;
}

// fu 369: holes in a split arch's strips. The default arch on the apron (crown 1 1/4" up from the width min side) and a
// shelf-pin row 1 1/2" in from that side: every mouth on the broad face the arch's slices cut into strips.
const pins: HoleRow = { id: 'p', ...defaultShelfPinRow(createBoard(apron))! };
const one: HoleRow = { ...pins, id: 'o', count: 1, station: 15 };
// Beside the arch, past the dado: a single bore in a BOX cell's face, coplanar with the slices' faces.
const inBox: HoleRow = { ...pins, id: 'x', count: 1, station: 29.5, inset: 2.5 };
const raked: HoleRow = { ...pins, id: 'k', diameter: 0.625, depth: 'through', station: 14, count: 3, pitch: 0.64, inset: 2.5, tiltAcross: 0.3 };
const stile = { length: 30, width: 5, thickness: 0.75 };
const stileArch: CurveCut = { id: 'a', ...defaultArch(stile)!, vFrom: 'max' };
const holedCases: [string, Board][] = [
  ['a blind shelf-pin row', createBoard({ ...apron, curves: [arch], holes: [pins] })],
  ['a through shelf-pin row', createBoard({ ...apron, curves: [arch], holes: [{ ...pins, depth: 'through' }] })],
  ['one bore straddling the strips', createBoard({ ...apron, curves: [arch], holes: [one] })],
  ['a bore in a box cell beside the slices', createBoard({ ...apron, curves: [arch], cuts: [dado], holes: [inBox] })],
  ['a 35 mm hinge cup on an arched stile', createBoard({ ...stile, curves: [stileArch], holes: [{ id: 'c', ...defaultHingeCup(createBoard(stile)), station: 10 }] })],
  // fu 451: a row raked ACROSS (a spindle row), spaced along: the 5/8" rings sit 0.015" apart on their minor axes while their
  // discs (radius r·|bit|) overlap — before the fix the plane fell to the per-face split (1187 unmatched edges, measured).
  ['a raked row whose discs overlap and rings do not (fu 451)', createBoard({ ...apron, curves: [arch], holes: [raked] })],
  // fu 451: one raked bore 0.32" from the length-min end: its disc (radius ≈ 0.3263) reaches the end's loop edge, its ring
  // (0.3125 on the minor axis, along the length) clears it — the merged plane judges the drawn ring (convexHome).
  ['a raked bore whose disc reaches the end and ring does not (fu 451)', createBoard({ ...apron, curves: [arch], holes: [{ ...raked, count: 1, station: 0.32 }] })],
];

describe('a holed curved part\'s mesh is watertight, walls included (fu 369)', () => {
  it('the fixtures are what they claim: clean holes on a split arch\'s strips', () => {
    for (const [, b] of holedCases) {
      for (const c of b.curves) expect(curvePlan(b, c)?.clip).toBe(false);
      const { holes } = partGeometry(b);
      expect(holes.length).toBeGreaterThan(0);
      for (const h of holes) expect(holeInStock(b, h, stockChecks(b))).toBe(true);
    }
    // The single bore's mouth crosses faces of more than one body (it straddles a seam between strips).
    const straddle = holedCases[2]![1];
    const g = partGeometry(straddle);
    const touched = g.bodies.filter((body) => body.faces.some((f) => f.n[2] === 1 && holeTouches(g.holes[0]!, f.verts)));
    expect(touched.length).toBeGreaterThan(1);
    // The box-cell bore's mouth is on a box cell.
    const boxed = holedCases[3]![1];
    const gb = partGeometry(boxed);
    expect(gb.bodies.some((body) => body.box !== null && body.faces.some((f) => holeTouches(gb.holes[0]!, f.verts)))).toBe(true);
  });
  it.each(holedCases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
});

/** The area the part's mesh draws on its thickness-max face (world +Y for a flat part), and a polygon's area in (x, y)
 *  board-local terms (length, width). */
function topArea(board: Board): number {
  const { bodies, holes } = partGeometry(board);
  let sum = 0;
  for (const body of bodies) {
    const p = bodyMesh(board, body, holes, bodies).positions;
    for (let t = 0; t < p.length / 9; t += 1) {
      const o = 9 * t;
      if (Math.abs(p[o + 1]! - board.thickness / 2) > 1e-6 || Math.abs(p[o + 4]! - board.thickness / 2) > 1e-6 || Math.abs(p[o + 7]! - board.thickness / 2) > 1e-6) continue;
      sum += Math.abs((p[o + 3]! - p[o]!) * (p[o + 8]! - p[o + 2]!) - (p[o + 6]! - p[o]!) * (p[o + 5]! - p[o + 2]!)) / 2;
    }
  }
  return sum;
}
const polyArea = (poly: readonly V3[]) => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

describe('a holed plane the merge cannot trust keeps the per-face path (fu 369)', () => {
  // Two OVERLAPPING bores on the strips (both clean by holeInStock, which does not judge meets-hole): earcut given two
  // overlapping rings as holes covers the wrong area, so the plane is left to faceTriangles' disjoint split.
  it('overlapping bores: the face loses exactly the union of the two mouths', () => {
    const plain = createBoard({ ...apron, curves: [arch] });
    const board = createBoard({ ...apron, curves: [arch], holes: [one, { ...one, id: 'q', station: 15.1 }] });
    const a = partGeometry(board).holes[0]!, b = partGeometry(board).holes[1]!;
    for (const h of partGeometry(board).holes) expect(holeInStock(board, h, stockChecks(board))).toBe(true);
    const ra = holeRing(a, 0), rb = holeRing(b, 0);
    let both: V3[] = [...rb];
    for (const q of holePrism(a).slice(0, ra.length)) both = clipPolygon(both, q);
    const mouths = polyArea(ra) + polyArea(rb) - polyArea(both);
    expect(polyArea(both)).toBeGreaterThan(0);
    expect(topArea(board)).toBeCloseTo(topArea(plain) - mouths, 6);
  });
  // Angled holes Task 4: two TILTED bores (45° along the row) whose mouth ELLIPSES overlap where circles of their radius
  // would not (0.3" apart; 2r = 0.25", 2r·√2 ≈ 0.354"). Both clean by holeInStock (it does not judge meets-hole): judged by
  // their radius alone, the merge and the per-face path would both hand earcut two overlapping rings.
  it('overlapping tilted mouths (ellipses overlap, circles of their radius do not): the face loses exactly their union', () => {
    const plain = createBoard({ ...apron, curves: [arch] });
    const t = { ...one, tiltAlong: 1 };
    const board = createBoard({ ...apron, curves: [arch], holes: [t, { ...t, id: 'q', station: 15.3 }] });
    const [a, b] = partGeometry(board).holes as [Hole, Hole];
    for (const h of [a, b]) expect(holeInStock(board, h, stockChecks(board))).toBe(true);
    expect(Math.abs(a.centre[0] - b.centre[0])).toBeGreaterThan(2 * a.radius);
    const ra = holeRing(a, 0), rb = holeRing(b, 0);
    let both: V3[] = [...rb];
    for (const q of holePrism(a).slice(0, ra.length)) both = clipPolygon(both, q);
    expect(polyArea(both)).toBeGreaterThan(0);
    expect(topArea(board)).toBeCloseTo(topArea(plain) - (polyArea(ra) + polyArea(rb) - polyArea(both)), 6);
  });
  // A FAULTED bore (breaking out of the length-min end) on the same face as a clean one: the merge would triangulate
  // around the clean ring only and cover the faulted mouth with face.
  it('a faulted bore on the plane: its mouth is still open', () => {
    const plain = createBoard({ ...apron, curves: [arch] });
    const board = createBoard({ ...apron, curves: [arch], holes: [one, { ...one, id: 'e', station: 0.05 }] });
    const [clean, faulted] = partGeometry(board).holes as [Hole, Hole];
    expect(holeInStock(board, clean, stockChecks(board))).toBe(true);
    expect(holeInStock(board, faulted, stockChecks(board))).toBe(false);
    const inPart = clipPolygon(holeRing(faulted, 0), { n: [1, 0, 0], d: 0 });
    expect(topArea(board)).toBeCloseTo(topArea(plain) - polyArea(holeRing(clean, 0)) - polyArea(inPart), 6);
  });
});

describe('a curved part\'s section cap has no interior cracks', () => {
  it.each(holedCases)('%s, cut across its bores', (_name, board) => {
    expect(capCracks(board, 'top', 0.6)).toBe(0);
  });
  // A flat part: thickness is world Y, so a 'top' plane cuts parallel to the broad faces — across every slice.
  it.each(cases)('%s, cut parallel to its broad faces', (_name, board) => {
    expect(capCracks(board, 'top', 0.6)).toBe(0);
  });
});

// Profile runs b1 (Task 5): a profile that FOLLOWS the outline — the skeleton's band pieces, the rest of the outline, B1's
// run-outs, every body through bodyMesh — must close too, holes included, and its section cap must have no interior crack.
const side = (across: 'length' | 'width', from: 'min' | 'max') => ({ across, from });
const sweptTop = topCorners(2);
/** A 35 mm hinge cup on the 2" corner top, 10" along and 2" in from the front: clear of the 1/4" band (and its reach). */
const cupClear: HoleRow = { id: 'cup', ...defaultHingeCup(createBoard({ length: 36, width: 20, thickness: 0.75 })), station: 10, inset: 2 };
const sweptCases: [string, Board][] = [
  ['roundover 1/4 along the arched apron (End to end)', apronArch],
  ['roundover 1/4 all round the 2" corners', sweptTop],
  ['roundover 1/4 all round the 1/2" corners', topCorners(0.5)],
  ['thumbnail 3/4 × 1/4 all round the 2" corners', topCorners(2, loop('p1', 0.75, 'thumbnail'))],
  ['bead 1/4 (quirk 1/16) all round the 2" corners', topCorners(2, loop('p1', 0.25, 'bead'))],
  ['cove 3/8 all round the 2" corners', topCorners(2, loop('p1', 0.375, 'cove'))],
  ['ogee 3/8 all round the 2" corners', topCorners(2, loop('p1', 0.375, 'ogee'))],
  ['ogee 3/8 all round the 2" corners, facing the edge', topCorners(2, { ...loop('p1', 0.375, 'ogee'), facing: 'edge' })],
  ['roundover 3/8 round the half-round notch', notchEdge],
  ['roundover 1/4 End to end on the front, round the 2" corners (B1 run-outs)', frontOnly],
  ['cove 3/8 End to end on the front, round the 2" corners (B1 run-outs)', topCorners(2, endToEnd('p1', side('width', 'min'), 0.375, 'cove'))],
  ['the 2" corner loop with a 35 mm hinge cup clear of the band', { ...sweptTop, holes: [cupClear] }],
  // Review Focus 4: All round the top AND the bottom.
  ['loops on the top and the bottom (Review Focus 4)', { ...sweptTop, profiles: [loop('t'), loop('m', 0.25, 'roundover', 'min')] }],
  // Review Focus 5: a dado across the width at 18" and a 45° chamfer on the bottom long edge, under the loop.
  ['the loop over a dado and a chamfer (Review Focus 5)', { ...sweptTop,
    cuts: [{ id: 'd', face: 'thickness', from: 'max', across: 'width', offset: 17.625, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 }],
    angleCuts: [{ id: 'ch', ...chamferCut({ face: 'width', from: 'min', along: 'thickness', alongFrom: 'min', legFace: 0.25, legAlong: 0.25 }, sweptTop) }] }],
];
describe('a swept profile\'s mesh is watertight, and its cap has no interior crack (profile runs b1)', () => {
  it('the fixtures are what they claim: every profile built, the cup clean', () => {
    for (const [name, b] of sweptCases) expect(builtSwept(geometryBoard(b)), name).toHaveLength(b.profiles.length);
    const cupped = sweptCases[11]![1];
    expect(holeFaults(cupped, cupped.holes[0]!)).toEqual([]);
    for (const h of partGeometry(cupped).holes) expect(holeInStock(cupped, h, stockChecks(cupped))).toBe(true);
  });
  it.each(sweptCases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  // Through the band (a face-max profile's waste is the top quarter inch) and, for Review Focus 4, the bottom's.
  it.each(sweptCases)('%s: the cap across the band', (_name, board) => {
    expect(capCracks(board, 'top', 0.6)).toBe(0);
    if (board.profiles.some((p) => p.face === 'min')) expect(capCracks(board, 'top', 0.15)).toBe(0);
  });
});

// Profile runs b2 (Task 6): a stop on a turned path (its run-out revolved about the bit's axis outside the stop's model chord,
// `stopRunoutPieces`) and runs across two sides must close too — every Task 4 wood case, Task 5's wrapping and station repros,
// the chiral two-side run and its mirror, and the arch's stops with a 1/4" bore beside the run-out.
const archHole: HoleRow = { id: 'h', ...defaultHole(stopOnArch), station: 21, inset: 1.75 };
const b2Cases: [string, Board, number][] = [
  ['stopOnCorner() — roundover 1/4 stopped on a convex corner arc', stopOnCorner(), 2],
  ['stopOnCorner(cove 3/8)', stopOnCorner('cove', 0.375), 2],
  ['stopOnArch — both stops on the concave arch', stopOnArch, 2],
  ['stopOnNotch — a stop on the half-round notch', stopOnNotch, 2],
  ['bowFront — both stops on a convex bow', bowFront, 2],
  ['frontAndEnds() — two sides round the corner arcs', frontAndEnds(), 2],
  ['frontAndEnds(cove 3/8)', frontAndEnds('cove', 0.375), 2],
  ['twoSideSharp — two sides round a sharp corner (R6\'s mitre)', twoSideSharp, 2],
  ['zoneStop() — a stop inside the end-chord zone (Q13)', zoneStop(), 2],
  ['wrapThree — three sides, back through the start stop\'s half-plane', wrapThree(), 2],
  ['wrapFour — four sides round three arcs', wrapFour(), 2],
  ['stationRightToBack — a B1 station and a stop', stationRightToBack(), 1],
  ['stationFrontToBack — a stop and a B1 station', stationFrontToBack(), 1],
  ['stationFrontToRight — a stop and a B1 station', stationFrontToRight(), 1],
  ['shortEnds — b1: B1 stations with no ε', shortEnds(), 0],
  ['chiralTwoSide(flat)', chiralTwoSide('flat'), 2],
  ['chiralTwoSide(flat) mirrored (mirrorPart)', mirrorPart(chiralTwoSide('flat')), 2],
  ['stopOnArch with a 1/4" bore beside the run-out', { ...stopOnArch, holes: [archHole] }, 2],
];
describe('a b2 profile\'s mesh is watertight, and its cap has no interior crack (profile runs b2)', () => {
  it('the fixtures are what they claim: every profile swept, built and unfaulted, its stops counted, the bore clean', () => {
    for (const [name, b, stops] of b2Cases) {
      const v = geometryBoard(b);
      expect(b.profiles.flatMap((q) => profileFaults(b, q)), name).toEqual([]);
      expect(builtSwept(v), name).toHaveLength(1);
      expect(sweptStops(v, v.profiles[0]!), name).toHaveLength(stops);
    }
    const holed = b2Cases[b2Cases.length - 1]![1];
    expect(holeFaults(holed, holed.holes[0]!)).toEqual([]);
    for (const h of partGeometry(holed).holes) expect(holeInStock(holed, h, stockChecks(holed))).toBe(true);
  });
  it.each(b2Cases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  it.each(b2Cases)('%s: the cap across the band', (_name, board) => {
    expect(capCracks(board, 'top', 0.6)).toBe(0);
  });
});

// Task 6 fix round 1 (the review's I2): a four-side run whose two stops sit near ONE sharp corner — within the reach of it on
// both sides the two ends' bands overlap. Stops 0.05–0.3" from the corner on each side (the review's cases among them).
const GAPS = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3];
const gapCases: [string, Board][] = GAPS.flatMap((a) => GAPS.map((g) => [`right end at ${a}, front at 30 − ${g}`, cornerGap(a, g)] as [string, Board]));
describe('a run whose two stops meet near one sharp corner is watertight (Task 6 fix round 1, I2)', () => {
  it('the fixtures are what they claim: unfaulted, built swept, two stops', () => {
    for (const [name, b] of gapCases) {
      const v = geometryBoard(b);
      expect(profileFaults(b, b.profiles[0]!), name).toEqual([]);
      expect(builtSwept(v), name).toHaveLength(1);
      expect(sweptStops(v, v.profiles[0]!), name).toHaveLength(2);
    }
  });
  it.each(gapCases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  it.each(gapCases)('%s: the cap across the band', (_name, board) => {
    expect(capCracks(board, 'top', 0.6)).toBe(0);
  });
});

// Task 6 fix round 2 (N2): the two ends' overlap for every section kind (cove with a fillet, ogee both facings, bead, thumbnail),
// a mirrored part and a face-min part — watertight, with an uncracked cap.
const kindGapCases: [string, Board][] = overlapCases().map((c) => [c.name, c.board]);
describe('a run whose two ends\' bands overlap is watertight for every section kind (Task 6 fix round 2, N2)', () => {
  it.each(kindGapCases)('%s', (_name, board) => {
    expect(profileFaults(board, board.profiles[0]!)).toEqual([]);
    expect(builtSwept(geometryBoard(board))).toHaveLength(1);
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  it.each(kindGapCases)('%s: the cap across the band', (_name, board) => {
    const p = board.profiles[0]!;
    expect(capCracks(board, 'top', p.face === 'max' ? 0.7 : 0.05)).toBe(0);
  });
});

// Angled holes Task 4 (spec §6.1): a TILTED bore's mesh is watertight — its mouth (and a through exit) an ellipse cut from
// the face, its wall ruled along the bit, a blind bottom square to the bit. Kept apart from holedCases: those also run
// capCracks, and a tilted bore's section caps are not this task's.
const seat = { length: 20, width: 10, thickness: 1.5 };
const tiltedBore = (over: Partial<HoleRow>): HoleRow => ({ id: 't', face: 'thickness', from: 'min', diameter: 0.75, depth: 'through', along: 'length',
  alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 3, tiltAlong: 0.25, tiltAcross: 0.1, ...over });
const tiltedCases: [string, Board][] = [
  ['a through tilted bore in a flat board', createBoard({ ...seat, holes: [tiltedBore({})] })],
  ['a blind tilted bore in a flat board', createBoard({ ...seat, holes: [tiltedBore({ from: 'max', depth: 1, tiltAlong: -0.3, tiltAcross: 0.2 })] })],
  ['a blind tilted bore on a split arch\'s strips', createBoard({ ...apron, curves: [arch], holes: [{ ...one, tiltAlong: 0.3 }] })],
  ['a through tilted bore on a split arch\'s strips (the exit ring off the mouth\'s centre)',
    createBoard({ ...apron, curves: [arch], holes: [{ ...one, depth: 'through', tiltAlong: 0.3, tiltAcross: 0.1 }] })],
  ['a tilted bore beside a stopped roundover\'s run-out', stoppedBoard('roundover', 3, 3, 'face', [{ ...clearBore(), tiltAlong: 0.3 }])],
];
describe('a tilted bore\'s mesh is watertight (angled holes Task 4)', () => {
  it('the fixtures are what they claim: every bore tilted and clean', () => {
    for (const [name, b] of tiltedCases) {
      const { holes } = partGeometry(b);
      expect(holes.length, name).toBeGreaterThan(0);
      for (const h of holes) {
        const lateral = [0, 1, 2].filter((i) => i !== ['length', 'width', 'thickness'].indexOf(h.axis)).map((i) => h.bit[i]!);
        expect(lateral.some((x) => x !== 0), name).toBe(true);
        expect(holeInStock(b, h, stockChecks(b)), name).toBe(true);
      }
      for (const r of b.holes) expect(holeFaults(b, r), name).toEqual([]);
    }
    for (const [, b] of tiltedCases.slice(2, 4)) for (const c of b.curves) expect(curvePlan(b, c)?.clip).toBe(false);
  });
  it.each(tiltedCases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
});

// Counterbores Task 4 (spec §6.1): a headed bore is the union of its two convex pieces — the head (a cylinder, or a
// countersink's frustum) and the bore past it. The entry face's hole is the HEAD's ring; a counterbore steps down on a
// flat annulus at its depth, a countersink's cone ends on the bore's own mouth ring; every ring shared, so watertight.
const facesOf = (m: { positions: Float32Array; normals: Float32Array }) => {
  const out: { ys: number[]; ny: number }[] = [];
  for (let t = 0; t < m.positions.length / 9; t += 1) {
    out.push({ ys: [m.positions[9 * t + 1]!, m.positions[9 * t + 4]!, m.positions[9 * t + 7]!], ny: m.normals[9 * t + 1]! });
  }
  return out;
};
describe('a headed bore\'s mesh is watertight and stepped (counterbores Task 4)', () => {
  it('the fixtures are what they claim: every row headed, legal and clean; the apron\'s arch split', () => {
    for (const [name, b] of HEADED_CASES) {
      const { holes } = partGeometry(b);
      expect(holes.length, name).toBeGreaterThan(0);
      for (const h of holes) {
        expect(h.head, name).toBeDefined();
        expect(holeInStock(b, h, stockChecks(b)), name).toBe(true);
      }
      for (const r of b.holes) expect(holeFaults(b, r), name).toEqual([]);
      for (const c of b.curves) expect(curvePlan(b, c)?.clip, name).toBe(false);
    }
    expect(HEADED_CASES.filter(([, b]) => b.curves.length > 0).length).toBe(4);
    expect(partGeometry(HEADED_CASES[8]![1]).holes.length).toBe(20);
    // An apron head's mouth straddles the arch's strips: its HEAD piece reaches faces of more than one body.
    const g = partGeometry(HEADED_CASES[4]![1]);
    const head = holePieces(g.holes[0]!)[0]!;
    expect(g.bodies.filter((body) => body.faces.some((f) => f.n[2] === 1 && holeTouches(head, f.verts))).length).toBeGreaterThan(1);
  });
  it.each(HEADED_CASES)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  // A clean hole's mesh is unclipped, so its triangles count exactly: HOLE_SEGMENTS quads (96 triangles) per wall, the
  // annulus, or the cone; a blind bottom's 46. Axial normals (±Y on a flat part) are the annulus and the bottom; a
  // countersink's cone alone has normals partly axial (inward with an axial component back toward the mouth).
  it.each(HEADED_CASES.slice(0, 8))('%s: the head\'s wall, the step, then the bore', (_name, board) => {
    const { bodies, holes } = partGeometry(board);
    const h = holes[0]!;
    const cone = h.head!.kind === 'countersink';
    const tris = facesOf(holesMesh(board, holes, bodies, stockChecks(board))!);
    const bottom = h.through ? 0 : 46;
    expect(tris.length).toBe((cone ? 192 : 288) + bottom);
    expect(tris.filter((t) => Math.abs(t.ny) === 1).length).toBe((cone ? 0 : 96) + bottom);
    const slanted = tris.filter((t) => Math.abs(t.ny) > 1e-6 && Math.abs(t.ny) < 1 - 1e-6);
    expect(slanted.length).toBe(cone ? 96 : 0);
    // Every axial face (the annulus, a bottom) and every cone normal faces back toward the mouth: +Y entering from the
    // thickness max face (dir −1), −Y from the min face.
    for (const t of [...slanted, ...tris.filter((x) => Math.abs(x.ny) === 1)]) expect(Math.sign(t.ny)).toBe(-h.dir);
    // The step: the annulus lies at headDepth from the face; a cone's normals tilt by its half-angle.
    const y = (t: number) => h.centre[2] + h.dir * t - board.thickness / 2;
    if (!cone) for (const t of tris.filter((x) => Math.abs(x.ny) === 1).slice(0, 96)) for (const v of t.ys) expect(v).toBeCloseTo(y(h.head!.reach), 6);
    if (cone) {
      const half = (board.holes[0]!.headAngle! / 2) * Math.PI / 180;
      for (const t of slanted) expect(Math.abs(t.ny)).toBeCloseTo(Math.sin(half), 6);
    }
  });
  it('the entry face loses exactly the head\'s mouth (the HEAD\'s ring, radius R, cut from the face)', () => {
    const [, board] = HEADED_CASES[4]!;
    const plain = { ...board, holes: [] };
    const head = holePieces(partGeometry(board).holes[0]!)[0]!;
    expect(head.radius).toBe(0.25);
    expect(topArea(board)).toBeCloseTo(topArea(plain) - polyArea(holeRing(head, 0)), 6);
  });
  // A FAULTED headed bore on a curved part (its head breaking out of the length-min end; its bore clear of it), beside a
  // clean one on the same plane: the face the faulted head alone reaches is cut by the head's prism (the per-face path:
  // the merge must see the head reach the plane), so both mouths are open to radius R, not to the bore's.
  it('a faulted counterbore beside a clean one on the arch\'s strips: the face loses both heads\' mouths', () => {
    const [, one] = HEADED_CASES[4]!;
    const board = { ...one, holes: [one.holes[0]!, { ...one.holes[0]!, id: 'e', station: 0.2 }] };
    const plain = { ...one, holes: [] };
    const [ok, bad] = partGeometry(board).holes as [Hole, Hole];
    expect(holeInStock(board, ok, stockChecks(board))).toBe(true);
    expect(holeInStock(board, bad, stockChecks(board))).toBe(false);
    expect(bad.centre[0] - bad.radius).toBeGreaterThan(0);
    const mouth = clipPolygon(holeRing(holePieces(bad)[0]!, 0), { n: [1, 0, 0], d: 0 });
    expect(topArea(board)).toBeCloseTo(topArea(plain) - polyArea(holeRing(holePieces(ok)[0]!, 0)) - polyArea(mouth), 5);   // Float32 positions over a split face
  });
  // A faulted headed bore from the WIDTH face whose HEAD alone breaks out through the top (bore clear of it), beside a clean
  // one opening into that top plane: only the head's prism touches the plane's faces, so the faulted gate must read the
  // pieces. Handed whole holes (the bore's radius), it would let the merge cover the head's breakout with face.
  it('a faulted head breaking out into a plane a clean hole opens into, its bore short of it: the face loses the breakout', () => {
    const [, one] = HEADED_CASES[4]!;
    const base = one.holes[0]!;
    const side: HoleRow = { ...base, id: 's', face: 'width', from: 'max', station: 5, acrossFrom: 'max', inset: 0.2, depth: 0.5 };
    const board = { ...one, holes: [base, side] };
    const plain = { ...one, holes: [] };
    const [ok, bad] = partGeometry(board).holes as [Hole, Hole];
    expect(holeInStock(board, ok, stockChecks(board))).toBe(true);
    expect(holeInStock(board, bad, stockChecks(board))).toBe(false);
    const [head, bore] = holePieces(bad) as [Hole, Hole];
    // The head reaches the top plane (z = thickness/2 above its centre line); the bore does not.
    const topAt = 2; const reach = (h: Hole) => h.centre[topAt]! + h.radius;
    expect(reach(head)).toBeGreaterThan(one.thickness);
    expect(reach(bore)).toBeLessThan(one.thickness);
    const lost = polyArea(holeRing(holePieces(ok)[0]!, 0));
    // The head's chord on the top plane (half-width √(R² − 0.2²) over its 1/4" reach) is gone too: well over the sliver of rounding.
    expect(topArea(plain) - topArea(board)).toBeGreaterThan(lost + 0.05);
  });
  // Task 3's review: a THROUGH counterbore whose head reaches the far face is legal but faulted (too-deep, kept and
  // noted). Its bore piece has no length: the mesh draws the head, clipped to the stock as a faulted hole's, and nothing
  // of the bore.
  it.each([1.5, 1.75])('a through counterbore whose head is %s" deep in a 1 1/2" part builds, clipped, finite', (depth) => {
    const board = createBoard({ length: 20, width: 10, thickness: 1.5, holes: [{ id: 'cb', face: 'thickness', from: 'max', diameter: 0.25,
      depth: 'through', along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 3,
      head: 'counterbore', headDiameter: 0.5, headDepth: depth }] });
    expect(holeFaults(board, board.holes[0]!).map((f) => f.kind)).toEqual(['too-deep']);
    const { bodies, holes } = partGeometry(board);
    expect(holePieces(holes[0]!)[1]!.depth).toBeLessThanOrEqual(0);
    const m = holesMesh(board, holes, bodies, stockChecks(board))!;
    expect(m.positions.length).toBeGreaterThan(0);
    const half = [10, 0.75, 5];
    for (let i = 0; i < m.positions.length; i += 1) {
      expect(Number.isFinite(m.positions[i]!)).toBe(true);
      expect(Math.abs(m.positions[i]!)).toBeLessThanOrEqual(half[i % 3]! + 1e-6);
    }
    // The head's wall only: 96 triangles, every one radial (no annulus, no bore wall, no bottom).
    const tris = facesOf(m);
    expect(tris.length).toBe(96);
    expect(tris.every((t) => Math.abs(t.ny) < 1e-9)).toBe(true);
    // ...and it is the HEAD's (radius R = 1/4"), not the bore's: every vertex 1/4" from the axis (world x −5, z −2).
    for (let i = 0; i < m.positions.length; i += 3) expect(Math.hypot(m.positions[i]! + 5, m.positions[i + 2]! + 2)).toBeCloseTo(0.25, 6);
    for (const body of bodies) for (const x of bodyMesh(board, body, holes, bodies).positions) expect(Number.isFinite(x)).toBe(true);
  });
});

// fu 572 (far-side counterbore spec §7): an exit row's mesh is the entry's mirrored at the far face: the exit's wall from
// the far face's ring (radius R₂), its step annulus facing back toward the exit mouth, and the bore's wall between the
// two steps. The far face opens on the EXIT piece's ring. A faulted row (heads meet) builds, clipped, finite.
const exitRow: HoleRow = {
  id: 'x1', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min',
  station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5,
  head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8, exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2,
};
const sinkExitRow: HoleRow = { ...exitRow, head: 'countersink', headDiameter: 7 / 8, headDepth: undefined, headAngle: 82 };
const exitPart = (thickness: number, row: HoleRow, curves: CurveCut[] = []) => createBoard({ length: 12, width: 4, thickness, curves, holes: [row] });
/** The area of a part's faces lying in the thickness plane y = ±T/2 (sign ±1), as topArea's. */
function faceArea(board: Board, sign: number): number {
  const { bodies, holes } = partGeometry(board);
  const y = (sign * board.thickness) / 2;
  let sum = 0;
  for (const body of bodies) {
    const p = bodyMesh(board, body, holes, bodies).positions;
    for (let t = 0; t < p.length / 9; t += 1) {
      const o = 9 * t;
      if (Math.abs(p[o + 1]! - y) > 1e-6 || Math.abs(p[o + 4]! - y) > 1e-6 || Math.abs(p[o + 7]! - y) > 1e-6) continue;
      sum += Math.abs((p[o + 3]! - p[o]!) * (p[o + 8]! - p[o + 2]!) - (p[o + 6]! - p[o]!) * (p[o + 5]! - p[o + 2]!)) / 2;
    }
  }
  return sum;
}
const exitCases: [string, Board][] = [
  ['a counterbore with a far counterbore, from max', exitPart(1.5, exitRow)],
  ['a counterbore with a far counterbore, from min', exitPart(1.5, { ...exitRow, from: 'min' })],
  ['a countersink with a far counterbore', exitPart(1.5, sinkExitRow)],
  ['a counterbore with a far counterbore on the arched apron', createBoard({ ...apron, thickness: 1.5, curves: [arch],
    holes: [{ ...exitRow, station: 15, inset: 2.5 }] })],
];
describe('an exit counterbore\'s mesh is watertight and stepped at both faces (fu 572)', () => {
  it('the fixtures are what they claim: every row clean, with an exit piece of radius 7/16', () => {
    for (const [name, b] of exitCases) {
      for (const r of b.holes) expect(holeFaults(b, r), name).toEqual([]);
      const { holes } = partGeometry(b);
      for (const h of holes) {
        expect(holeInStock(b, h, stockChecks(b)), name).toBe(true);
        const exit = holePieces(h).find((p) => pieceRole(p) === 'exit');
        expect(exit?.radius, name).toBe(7 / 16);
      }
      for (const c of b.curves) expect(curvePlan(b, c)?.clip, name).toBe(false);
    }
  });
  it.each(exitCases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  // Five bands of 96 (a countersink: its cone in place of the head's wall and step, so four): the head's wall, its step,
  // the bore's wall, the exit's step, the exit's wall. Each step lies at its depth and faces back toward ITS mouth.
  it.each(exitCases.slice(0, 3))('%s: the head, the bore, the exit step facing the far face, the exit wall', (_name, board) => {
    const { bodies, holes } = partGeometry(board);
    const h = holes[0]!;
    const cone = h.head!.kind === 'countersink';
    const tris = facesOf(holesMesh(board, holes, bodies, stockChecks(board))!);
    expect(tris.length).toBe(cone ? 384 : 480);
    const axial = tris.filter((t) => Math.abs(t.ny) === 1);
    const y = (t: number) => h.centre[2] + h.dir * t - board.thickness / 2;
    const entry = axial.filter((t) => Math.sign(t.ny) === -h.dir);
    const exit = axial.filter((t) => Math.sign(t.ny) === h.dir);
    expect(entry.length).toBe(cone ? 0 : 96);
    expect(exit.length).toBe(96);
    for (const t of entry) for (const v of t.ys) expect(v).toBeCloseTo(y(h.head!.reach), 6);
    for (const t of exit) for (const v of t.ys) expect(v).toBeCloseTo(y(board.thickness - 0.5), 6);
  });
  it.each(exitCases)('%s: the far face loses exactly the exit\'s mouth (radius 7/16), the entry face the head\'s', (_name, board) => {
    const plain = { ...board, holes: [] };
    const h = partGeometry(board).holes[0]!;
    const ps = holePieces(h);
    const exit = ps.find((p) => pieceRole(p) === 'exit')!;
    const head = ps.find((p) => pieceRole(p) === 'head')!;
    const ring = holeRing(exit, 0);
    for (const p of ring) expect(Math.hypot(p[0] - exit.centre[0], p[1] - exit.centre[1])).toBeCloseTo(7 / 16, 12);
    const far = h.dir;   // entered from the face at −dir, so the far face is on the +dir side
    expect(faceArea(board, far)).toBeCloseTo(faceArea(plain, far) - polyArea(ring), 5);
    expect(faceArea(board, -far)).toBeCloseTo(faceArea(plain, -far) - polyArea(holeRing(head, 0)), 5);
  });
  // A 3/4" part: 3/8 + 1/2 > 3/4, the heads meet (too-deep, kept and noted). fu 1091 (heads-meet spec §3): the UNION, one
  // closed surface with the faces: watertight, every position finite and inside the part, and a step only where the radii
  // differ, at the junction, facing the wider side's mouth (fu 572 drew the two walls whole: 96 open edges, a gap).
  const meetCases: [string, HoleRow, 'entry' | 'exit' | null][] = [
    ['equal heads', exitRow, null],
    ['entry wider', { ...exitRow, headDiameter: 1 }, 'entry'],
    ['exit wider', { ...exitRow, exitHeadDiameter: 1 }, 'exit'],
    ['a countersink narrower than R\u2082 at the exit floor', sinkExitRow, 'exit'],
    ['a countersink crossing R\u2082 (a crease)', { ...sinkExitRow, headDiameter: 1, exitHeadDiameter: 1 / 2 }, null],
    ['an entry head swallowing the far end', { ...exitRow, headDiameter: 1, headDepth: 0.8 }, null],
    ['an exit swallowing the entry end', { ...exitRow, exitHeadDiameter: 1, exitHeadDepth: 0.8 }, null],
  ];
  it.each(['max', 'min'] as const)('equal heads in 0.7" stock, from %s: watertight where the junction does not round-trip in doubles', (from) => {
    // From min the near end is 0 + 0.2 and the far end (0 + 0.7) − (0.7 − 0.2) = 0.20000000000000007. Both walls end on the ONE
    // far-end ring anyway (grainTiling); the mesh's Float32 positions would absorb that ulp too, so this pins the result, not
    // the sharing (mutated 2026-12-16: two rings stay watertight here).
    const board = exitPart(0.7, { ...exitRow, from, headDepth: 0.3, exitHeadDepth: 0.5 });
    expect(headsMeet(partGeometry(board).holes[0]!)!.step).toBeNull();
    expect(unmatchedEdges(board).unmatched).toBe(0);
  });
  describe.each(['max', 'min'] as const)('heads that meet, from %s (fu 1091)', (from) => {
    it.each(meetCases)('%s: watertight, finite, inside the part, the step where it belongs', (_n, row, toward) => {
      const board = exitPart(0.75, { ...row, from });
      expect(holeFaults(board, board.holes[0]!).map((f) => f.kind)).toEqual(['too-deep']);
      const { triangles, unmatched } = unmatchedEdges(board);
      expect(triangles).toBeGreaterThan(0);
      expect(unmatched).toBe(0);
      const { bodies, holes } = partGeometry(board);
      const m = holesMesh(board, holes, bodies, stockChecks(board))!;
      const half = [6, 0.375, 2];
      for (let i = 0; i < m.positions.length; i += 1) {
        expect(Number.isFinite(m.positions[i]!)).toBe(true);
        expect(Math.abs(m.positions[i]!)).toBeLessThanOrEqual(half[i % 3]! + 1e-6);
      }
      const h = holes[0]!;
      const axial = facesOf(m).filter((t) => Math.abs(t.ny) === 1);
      expect(axial.length).toBe(toward ? 96 : 0);
      if (toward) {
        const at = headsMeet(h)!.at;
        // Facing the entry mouth is −dir along the axis (back toward it), the exit mouth +dir.
        for (const t of axial) {
          expect(Math.sign(t.ny)).toBe(toward === 'entry' ? -h.dir : h.dir);
          for (const v of t.ys) expect(v).toBeCloseTo(h.centre[2] + h.dir * at - board.thickness / 2, 6);
        }
      }
    });
  });
});

// Cam-and-bolt Task 4 (spec §5.1): a recognised pair draws as ONE void. The bolt's wall runs from its mouth ring to the
// intersection loop (camLoop) and has no bottom; the cam's wall has a window where the loop meets it, triangulated with the
// loop as a hole. The loop's vertices are the same numbers in both walls, so the pair closes with no tolerance.
const camBore = { id: 'cb', face: 'thickness' as const, from: 'max' as const, diameter: 3 / 16, depth: 'through' as const, along: 'length' as const,
  alongFrom: 'min' as const, station: 10, count: 3, pitch: 2, acrossFrom: 'min' as const, inset: 5.625, head: 'counterbore' as const,
  headDiameter: 0.375, headDepth: 0.25 };
/** A cam part with one pair (two stations) of a cam `R` mm and a bolt `r` mm, the bolt `off` above mid-thickness. */
const pairOf = (thickness: number, R: number, r: number, off: number, from: 'min' | 'max' = 'max') => camPart({ thickness, holes: [
  { ...CAM, from, diameter: mm(R), depth: Math.min(thickness - 0.05, thickness / 2 + mm(r) / 2 + 0.05 + off), inset: mm(R) + 0.3 },
  { ...BOLT, diameter: mm(r), depth: mm(R) + 0.3 + off * 2, inset: thickness / 2 + off }] });
const camCases: [string, Board][] = [
  ['the plain cam part', camPart()],
  ['the cam part with the Arch on it (split strips)', camPart({ curves: [ARCH] })],
  ['the mirrored cam part (the window about ring index 0)', mirrorPart(camPart())],
  ['the cam part beside a counterbored row', camPart({ holes: [{ ...CAM }, { ...BOLT }, camBore] })],
  // Found by a sweep of sizes (Task 4): r/R = 1/2 puts the loop's sides at exactly 30° (four columns), each on a column's
  // line, collinear in 3D with its top and far vertices; and a deep cam entered from below with a slim bolt, whose long
  // window triangles' own normals lean off the radial (winding judged in the unrolled plane, not against it).
  ['a 6 mm bolt into a 12 mm cam (the loop\'s sides on column lines)', pairOf(0.75, 12, 6, 0.1)],
  ['a 5 mm bolt into a deep 35 mm cam entered from below (long window triangles)', pairOf(1.5, 35, 5, 0.03, 'min')],
];
const camDado = { id: 'd', face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 0.5, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 };

/** A board-local point as the mesh's Float32 world position (putWall: the world offset, centred on the extents). */
function worldOf(board: Board): (p: V3) => [number, number, number] {
  const frame = axisFrame(board);
  const dims = frame.map((a) => DIMENSION_ORDER.indexOf(a.dim));
  const ex = boardExtents(board);
  return (p) => [0, 1, 2].map((i) => Math.fround(toWorldOffset(board, i, p[dims[i]!]!, frame) - ex[i]! / 2)) as [number, number, number];
}
const along = (h: Pick<Hole, 'axis' | 'dir' | 'centre'>, t: number): V3 => {
  const p: V3 = [h.centre[0], h.centre[1], h.centre[2]];
  p[DIMENSION_ORDER.indexOf(h.axis)] += h.dir * t;
  return p;
};
/** The distance of world point q from the segment of a hole's axis (mouth to `depth`), or null when q is past either end. */
function axisDistance(board: Board, h: Pick<Hole, 'axis' | 'dir' | 'centre'>, depth: number, q: readonly number[]): number | null {
  const w = worldOf(board);
  const p0 = w(h.centre); const p1 = w(along(h, depth));
  const d = [0, 1, 2].map((i) => p1[i]! - p0[i]!); const l = Math.hypot(d[0]!, d[1]!, d[2]!);
  const u = d.map((x) => x / l);
  const s = [0, 1, 2].reduce((m, i) => m + (q[i]! - p0[i]!) * u[i]!, 0);
  if (s < -1e-9 || s > l + 1e-9) return null;
  return Math.hypot(...[0, 1, 2].map((i) => q[i]! - p0[i]! - s * u[i]!));
}
const vertexKeys = (p: Float32Array) => new Set(Array.from({ length: p.length / 3 }, (_, i) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`));

describe('a cam-and-bolt pair\'s mesh is watertight, one void (cam-and-bolt Task 4)', () => {
  it('the fixtures are what they claim: every hole paired and clean, and every loop vertex drawn', () => {
    for (const [name, b] of camCases) {
      const { bodies, holes } = partGeometry(b);
      const paired = holes.filter((h) => h.mate);
      expect(paired.length, name).toBe(4);
      for (const h of paired) expect(holeInStock(b, h, stockChecks(b)), name).toBe(true);
      const drawn = vertexKeys(holesMesh(b, holes, bodies, stockChecks(b))!.positions);
      const w = worldOf(b);
      for (const h of paired.filter((x) => x.mate!.role === 'cam')) for (const p of camLoop(h)) expect(drawn.has(w(p).join(',')), name).toBe(true);
    }
    expect(partGeometry(camCases[1]![1]).bodies.length).toBeGreaterThan(1);
  });
  it.each(camCases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  it.each(camCases)('no wall in air: %s', (name, board) => {
    const { bodies, holes } = partGeometry(board);
    const checks = stockChecks(board);
    for (const bolt of holes.filter((h) => h.mate?.role === 'cam')) {
      const cam = holes.find((h) => h.mate?.role === 'bolt' && h.centre.every((x, i) => x === bolt.mate!.centre[i]))!;
      expect(cam, name).toBeDefined();
      // The bolt's mesh never enters the cam's air: no vertex nearer the cam's axis than R, within the cam's depth.
      const bp = holeMesh(board, bolt, bodies, checks).positions;
      for (let i = 0; i < bp.length; i += 3) {
        const d = axisDistance(board, cam, cam.depth, [bp[i]!, bp[i + 1]!, bp[i + 2]!]);
        if (d !== null) expect(d, name).toBeGreaterThanOrEqual(cam.radius - 1e-6);
      }
      // The cam's wall is open where the bolt runs into it: no triangle's centroid nearer the bolt's axis than r, along the
      // bolt (mouth to its end at the cam's axis — past it lies the cam's far side, which the bolt never reaches).
      const cp = holeMesh(board, cam, bodies, checks).positions;
      for (let t = 0; t < cp.length; t += 9) {
        const c = [0, 1, 2].map((i) => (cp[t + i]! + cp[t + 3 + i]! + cp[t + 6 + i]!) / 3);
        const d = axisDistance(board, bolt, bolt.depth, c);
        if (d !== null) expect(d, name).toBeGreaterThanOrEqual(bolt.radius - 1e-6);
      }
    }
  });
  it('a dado crossing a cam: both bores faulted and clipped, the loop seam still closed', () => {
    const board = camPart({ cuts: [camDado] });
    const { bodies, holes } = partGeometry(board);
    const paired = holes.filter((h) => h.mate);
    expect(paired.length).toBe(4);
    for (const h of paired) expect(holeInStock(board, h, stockChecks(board))).toBe(false);
    const p = holesMesh(board, holes, bodies, stockChecks(board))!.positions;
    const w = worldOf(board);
    const loopKeys = new Set(paired.filter((h) => h.mate!.role === 'cam').flatMap((h) => camLoop(h).map((q) => w(q).join(','))));
    const count = new Map<string, number>();
    const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
    for (let t = 0; t < p.length / 9; t += 1) {
      const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
      for (let e = 0; e < 3; e += 1) count.set(`${k[e]}|${k[(e + 1) % 3]}`, (count.get(`${k[e]}|${k[(e + 1) % 3]}`) ?? 0) + 1);
    }
    let seam = 0; let open = 0;
    for (const [edge, n] of count) {
      const [a, b] = edge.split('|') as [string, string];
      if (!loopKeys.has(a) || !loopKeys.has(b)) continue;
      seam += 1;
      if ((count.get(`${b}|${a}`) ?? 0) !== n) open += 1;
    }
    expect(seam).toBeGreaterThan(0);
    expect(open).toBe(0);
  });
  describe('two Cam locks on one part, across postures and turns', () => {
    for (const posture of ['flat', 'on-edge', 'upright'] as const) {
      for (const rotation of [0, 90, 270] as const) {
        it(`${posture} at ${rotation}: every hole paired, 0 unmatched edges`, () => {
          const base = createBoard({ id: 'p', length: 30, width: 11.25, thickness: 0.75, posture, rotation });
          const rows = (['min', 'max'] as const).flatMap((end, e) => {
            const [cam, bolt] = defaultCamLock(base, end)!;
            return [{ id: `c${e}`, ...cam }, { id: `b${e}`, ...bolt }];
          });
          const board = { ...base, holes: rows };
          const { holes } = partGeometry(board);
          expect(holes.length).toBeGreaterThan(0);
          for (const h of holes) expect(h.mate).toBeDefined();
          const { triangles, unmatched } = unmatchedEdges(board);
          expect(triangles).toBeGreaterThan(0);
          expect(unmatched).toBe(0);
        });
      }
    }
  });
  // The faulted path is not watertight for any hole (spec Amended R2, fu 597): both cases stay todo, with their measured counts
  // (a dado through a cam: 1013 unmatched, and the part has a box cell, which unmatchedEdges refuses; a thinned part that
  // unpairs: 820, the untouched headless faulted path). The pair's own seam, the loop, is closed on it (the test above).
  it.todo('a dado crossing a cam: the whole part is watertight (pending ruling: measured 1013 unmatched, faulted path)');
  it.todo('a thinned part unpairs and stays watertight (pending ruling: measured 820 unmatched, faulted headless path)');
});

// fu 599 (cam floor window), Task 4: a pair whose bolt touches or dips into the cam's floor. The bolt's wall runs to the
// groove's loop above the floor and full length below it, with the two crossing facets split and a bottom piece below the
// floor; the cam's wall window opens onto the floor and the floor has its notch. Every shared point from camGroove.
/** `hafele` on a 3/4" part with the cam `D` deep (the bolt's centre t = 3/8" from the cam's mouth). */
const dipAt = (D: number) => hafele(0.75, D);
const T = 0.375; const RB = mm(4);
const floorCases: [string, Board, 'touching' | 'dipping'][] = [
  ['Häfele 19 mm: touching, δ = 0', hafele(mm(19)), 'touching'],
  ['touching at δ = +DIP_MIN (the bolt just under the floor)', dipAt(T + RB - DIP_MIN * (1 - 1e-6)), 'touching'],
  ['touching at δ = −DIP_MIN (the bolt just over the floor)', dipAt(T + RB + DIP_MIN * (1 - 1e-6)), 'touching'],
  ['Häfele 3/4": the dip', hafele(0.75), 'dipping'],
  ['a deep dip (the cam 10.5 mm)', hafele(0.75, mm(10.5)), 'dipping'],
  ['a dip just past DIP_MIN', dipAt(T + RB - DIP_MIN * 1.01), 'dipping'],
  ['the deepest dip (the floor 2·DIP_MIN past the bolt\'s centre line)', dipAt(T + 2 * DIP_MIN), 'dipping'],
  ['Häfele 3/4" with the Arch (split strips)', { ...hafele(0.75), curves: [ARCH] }, 'dipping'],
  ['Häfele 3/4" mirrored', mirrorPart(hafele(0.75)), 'dipping'],
  ['Häfele 3/4" beside a counterbored row', { ...hafele(0.75), holes: [...hafele(0.75).holes, camBore] }, 'dipping'],
  ['Häfele 3/4" with the cam entered from min', camPart({ thickness: 0.75, holes: [{ ...CAM, from: 'min', depth: mm(13.5) }, { ...BOLT, inset: 0.375 }] }), 'dipping'],
];
/** Every hole of the part paired and clean, and each bolt's floor case `kind`. */
function pairsAs(board: Board, kind: 'touching' | 'dipping' | null, name: string): void {
  const { holes } = partGeometry(board);
  const paired = holes.filter((h) => h.mate);
  expect(paired.length, name).toBe(4);
  for (const h of paired) expect(holeInStock(board, h, stockChecks(board)), name).toBe(true);
  if (kind) for (const h of paired.filter((x) => x.mate!.role === 'cam')) expect(camFloorCase(h.mate!, h), name).toBe(kind);
}

describe('a touching or dipping cam pair is watertight (fu 599 floor window)', () => {
  it('the fixtures are what they claim: 4 paired clean holes, the floor case named, every groove point drawn', () => {
    for (const [name, b, kind] of floorCases) {
      pairsAs(b, kind, name);
      const { bodies, holes } = partGeometry(b);
      const drawn = vertexKeys(holesMesh(b, holes, bodies, stockChecks(b))!.positions);
      const w = worldOf(b);
      for (const h of holes.filter((x) => x.mate?.role === 'cam')) {
        const g = camGroove(h)!;
        expect(g.case, name).toBe(kind);
        for (const p of [...g.loop, ...g.P, ...(g.Q ?? [])]) expect(drawn.has(w(p).join(',')), name).toBe(true);
      }
    }
    expect(partGeometry(floorCases[7]![1]).bodies.length).toBeGreaterThan(1);
  });
  it.each(floorCases)('%s', (_name, board) => {
    const { triangles, unmatched } = unmatchedEdges(board);
    expect(triangles).toBeGreaterThan(0);
    expect(unmatched).toBe(0);
  });
  it.each(floorCases)('no wall in air: %s', (name, board) => {
    const { bodies, holes } = partGeometry(board);
    const checks = stockChecks(board);
    const centroids = (p: Float32Array) => Array.from({ length: p.length / 9 }, (_, t) => [0, 1, 2].map((i) => (p[9 * t + i]! + p[9 * t + 3 + i]! + p[9 * t + 6 + i]!) / 3));
    for (const bolt of holes.filter((h) => h.mate?.role === 'cam')) {
      const cam = holes.find((h) => h.mate?.role === 'bolt' && h.centre.every((x, i) => x === bolt.mate!.centre[i]))!;
      expect(cam, name).toBeDefined();
      // No bolt triangle in the cam's air above its floor (centroids: the groove's own corners lie on the floor, inside it).
      for (const c of centroids(holeMesh(board, bolt, bodies, checks).positions)) {
        const d = axisDistance(board, cam, cam.depth - 1e-9, c);
        if (d !== null) expect(d, name).toBeGreaterThanOrEqual(cam.radius - 1e-6);
      }
      // No cam triangle (wall or floor) in the bolt's air: the window and the floor's notch are open.
      for (const c of centroids(holeMesh(board, cam, bodies, checks).positions)) {
        const d = axisDistance(board, bolt, bolt.depth, c);
        if (d !== null) expect(d, name).toBeGreaterThanOrEqual(bolt.radius - 1e-6);
      }
    }
  });
  // Inv 16 (a line must sit on a feature that is drawn): every rim segment the cam and bolt rims name is an edge of the part's
  // drawn triangles, undirected, on the same Float32 vertex keys unmatchedEdges uses.
  it.each([['Häfele 19 mm: touching', hafele(mm(19))], ['Häfele 3/4": the dip', hafele(0.75)], ['a deep dip (the cam 10.5 mm)', hafele(0.75, mm(10.5))]] as const)(
    'every rim segment is an edge of the mesh: %s', (name, board) => {
      const { bodies, holes } = partGeometry(board);
      const meshes = shapedPart(geometryBoard(board)) ? [partMesh(board, bodies, holes).positions] : bodies.map((body) => bodyMesh(board, body, holes, bodies).positions);
      meshes.push(holesMesh(board, holes, bodies, stockChecks(board))!.positions);
      const edges = new Set<string>();
      for (const p of meshes) {
        const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
        for (let t = 0; t < p.length / 9; t += 1) for (let e = 0; e < 3; e += 1) {
          const a = key(3 * t + e); const b = key(3 * t + ((e + 1) % 3));
          edges.add(`${a}|${b}`); edges.add(`${b}|${a}`);
        }
      }
      const w = worldOf(board);
      const missing: string[] = [];
      let checked = 0;
      for (const h of holes.filter((x) => x.mate)) for (const [p, q] of holeRims(h)) {
        checked += 1;
        if (!edges.has(`${w(p).join(',')}|${w(q).join(',')}`)) missing.push(`${h.mate!.role === 'cam' ? 'bolt' : 'cam'} ${w(p)} -> ${w(q)}`);
      }
      expect(checked, name).toBeGreaterThan(0);
      expect(missing, name).toEqual([]);
    });
  // The sweep (spec §8): the cam's depth stepped from just under the bolt's centre line to past its lowest point, across
  // every bolt ring vertex's height (on it and 1e-7 either side: the crossing at or beside a generator) and both touching
  // edges. Every depth pairs; every one closes.
  it('the sweep: every cam depth from the centre line to past the bolt closes', () => {
    const { holes } = partGeometry(hafele(0.75));
    const bolt = holes.find((h) => h.mate?.role === 'cam')!;
    const a = DIMENSION_ORDER.indexOf(bolt.mate!.axis);
    const cam = bolt.mate!;
    const heights = holeRing(bolt, 0).map((p) => cam.dir * (p[a]! - cam.centre[a]!));
    const lo = T + 2 * DIP_MIN; const hi = T + RB + 0.01;
    const depths = Array.from({ length: 121 }, (_, i) => lo + ((hi - lo) * i) / 120);
    for (const h of heights) if (h > T + 2 * DIP_MIN && h < hi) depths.push(h - 1e-7, h, h + 1e-7);
    for (const s of [-1, 1]) for (const e of [-1e-12, 1e-12]) depths.push(T + RB + s * DIP_MIN + e);
    expect(depths.length).toBeGreaterThan(121 + 3 * 10);
    const failed: string[] = [];
    for (const D of depths) {
      const b = dipAt(D);
      pairsAs(b, null, `D = ${D}`);
      const { triangles, unmatched } = unmatchedEdges(b);
      if (triangles === 0 || unmatched !== 0) failed.push(`D = ${D}: ${unmatched} unmatched of ${triangles}`);
    }
    expect(failed).toEqual([]);
  });
});
