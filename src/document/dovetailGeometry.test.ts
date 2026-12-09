import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { Board, Dimension, Dovetail, HoleRow } from './types';
import { withDovetails } from './dovetailModel';
import { builtDovetails, dovetailCorners, dovetailFaults, dovetailLayout, jointLineOf, pinWidth } from './dovetails';
import { geometryBoard } from './profiles';
import { boardBodies, boardEdges, bodyVolume, clipConvex, geometryKey, partGeometry, type BodyFace } from './bodies';
import { axisFrame, DIMENSION_ORDER } from './geometry';
import { boardSnapPoints, fromWorld, toWorld } from './snapPoints';
import { drawView, FRONT, ISO, SIDE, TOP, worldBodies } from './drawing';
import { partFeatures } from './featureKeys';
import { curveLineEntries, curveLines } from './curveText';
import { buildDiagrams } from './diagram';
import { buildCutList } from './cutlist';
import { createDocument, flatDocument } from './document';
import { boardHoles } from './holes';
import { intoCurve } from './holeFaults';
import { stockProbe } from './cuts';
import { sectionCaps, type Section, type SectionAxis } from './section';
import { squareSpan } from './curves';
import { partMesh, bodyMesh, boardUVSignature, drawsAsBox, holesMesh } from '../viewport/grainTiling';
import { stockChecks } from './holeFaults';
import { shapedPart } from './profiles';
import { IMPERIAL, type Units } from '../units/length';
import type { V3 } from './angleCuts';
import { expectLapSlab, expectPartition as expectCornerPartition, halfBlindCorner, type HalfBlindCorner } from './dovetailFixtures';
import { lippedCorner, type LippedCorner } from './dovetailFixtures';
import { expectLipRabbet, throughCorner, unevenCorner, type WorldBox } from './dovetailFixtures';
import { endFacing } from './geometry';
import { dovetailSpan } from './dovetails';
import { dovetailZone } from './dovetails';
import { spanOf } from './curves';
import { createHash } from 'node:crypto';
import { dovetailViewCurves, dovetailZones, mirrorDovetails } from './dovetails';
import { contactRegions } from './designCheck';
import { dovetailLine } from './dovetailText';
import { dovetailBenches } from './dovetailBench';

/**
 * Dovetails become geometry (dovetails Task 3; spec §3.2, §3.5; Spec difference 1: round tenons' route — square-span view
 * curves through `geometryBoard`). The planner (Task 4) does not exist yet, so every corner here is built BY HAND:
 * two plain parts, each run out to the other's outside face; the corner, each part's run end and the pins' `outside` face
 * are read off the parts' WORLD boxes (never hard-coded), then `withDovetails` on each.
 */

const METRIC: Units = { display: 'metric-mm', precision: 1 };
type Vec = [number, number, number];

const local = (b: Board, w: readonly number[]) => fromWorld(b, w) as Record<Dimension, number>;
const near = (x: number, y: number) => Math.abs(x - y) <= 1e-9;

interface Corner { tails: Board; pins: Board; box: { min: Vec; max: Vec } }

/**
 * Dovetail one corner of two plain parts by hand (the controller's ruling): `tailDim`/`pinDim` the run dimensions. The
 * corner square is the intersection of the two world boxes; each part's `end` is the end of its run dimension the
 * square lies at; the pins' `outside` is the pin part's thickness face where the tail part's END face lies. Tails' depth =
 * the pin part's thickness; pins' depth = the tail part's thickness. Asserts the square is `tT × tP × H` and each part
 * runs out (its end face on the square's far face).
 */
function dovetail(tail: Board, tailDim: Dovetail['dim'], pin: Board, pinDim: Dovetail['dim'], N: number, s: number, p: number): Corner {
  // ONE corner builder: `dovetailFixtures.ts`' `throughCorner` (lifted from this helper, uneven corners Task 1).
  return throughCorner(tail, tailDim, pin, pinDim, N, s, p);
}

// ---- World bodies --------------------------------------------------------------------------------------------------

/** A part's bodies as world faces (true outward world normals: the turn table's per-axis sign; no lean here). */
function worldFaces(b: Board): BodyFace[][] {
  const frame = axisFrame(b);
  const W = (v: readonly number[]): V3 => toWorld(b, { length: v[0]!, width: v[1]!, thickness: v[2]! }) as V3;
  const dir = (n: readonly number[]): V3 => [0, 1, 2].map((i) => n[DIMENSION_ORDER.indexOf(frame[i]!.dim)]! * (frame[i]!.reversed ? -1 : 1)) as V3;
  return partGeometry(b).bodies.map((body) => body.faces.map((f) => ({ n: dir(f.n), verts: f.verts.map(W) })));
}
/** `worldBodies`' inside half-spaces of each body (a box's six when it took the box path). */
function insidePlanes(b: Board): { n: V3; d: number }[][] {
  return worldBodies(b).map((wb) => {
    if (!wb.box) return wb.planes.map(({ m, c }) => ({ n: [...m] as V3, d: c }));
    const out: { n: V3; d: number }[] = [];
    for (let i = 0; i < 3; i += 1) {
      const n: V3 = [0, 0, 0]; n[i] = 1;
      const m: V3 = [0, 0, 0]; m[i] = -1;
      out.push({ n, d: -wb.box.min[i]! }, { n: m, d: wb.box.max[i]! });
    }
    return out;
  });
}
const clipAll = (faces: BodyFace[], planes: readonly { n: V3; d: number }[]) => {
  let f = faces;
  for (const h of planes) { f = clipConvex(f, h); if (f.length === 0) break; }
  return f;
};
const vol = (faces: BodyFace[]) => (faces.length >= 4 ? bodyVolume({ box: null, faces }) : 0);
const boxPlanes = (box: { min: Vec; max: Vec }) => [0, 1, 2].flatMap((i) => {
  const n: V3 = [0, 0, 0]; n[i] = 1;
  const m: V3 = [0, 0, 0]; m[i] = -1;
  return [{ n, d: -box.min[i]! }, { n: m, d: box.max[i]! }];
});

/** The partition (spec §10): the two parts' wood inside the corner square is exactly the square (1e-9 relative), and no
 *  tail-part body shares volume with a pin-part body (pairwise, < 1e-12). */
function expectPartition(c: Corner) {
  expect(builtDovetails(c.tails).length).toBeGreaterThan(0);
  expect(builtDovetails(c.pins).length).toBeGreaterThan(0);
  const square = boxPlanes(c.box);
  const ext = [0, 1, 2].map((i) => c.box.max[i]! - c.box.min[i]!);
  const V = ext[0]! * ext[1]! * ext[2]!;
  const inT = worldFaces(c.tails).map((f) => clipAll(f, square)).filter((f) => vol(f) > 0);
  const inP = worldFaces(c.pins).map((f) => clipAll(f, square)).filter((f) => vol(f) > 0);
  const total = [...inT, ...inP].reduce((s, f) => s + vol(f), 0);
  expect(Math.abs(total - V) / V).toBeLessThanOrEqual(1e-9);
  // Not vacuous: the tail part's share is its tails, from the layout by hand — N tails of mean width Te − X/s (Te at the
  // end face, Te − 2X/s at the baseline), X = the pin part's thickness deep, through the tail part's thickness.
  const t = builtDovetails(c.tails).find((d) => d.depth === c.pins.thickness)!;
  const { Te } = dovetailLayout(c.tails[jointLineOf(t.dim)], t.count, t.slope, t.pin);
  const tails = t.count * (Te - t.depth / t.slope) * t.depth * c.tails.thickness;
  const tVol = inT.reduce((s, f) => s + vol(f), 0);
  expect(Math.abs(tVol - tails) / V).toBeLessThanOrEqual(1e-9);
  const pinPlanes = insidePlanes(c.pins);
  let worst = 0;
  for (const f of inT) for (const h of pinPlanes) worst = Math.max(worst, vol(clipAll(f, h)));
  expect(worst).toBeLessThan(1e-12);
}

// ---- Fixtures ------------------------------------------------------------------------------------------------------

/** A drawer (box joints' overlap form, every part run to the outside): Front/Back on edge along X (thickness on Z,
 *  `tFB`), the sides on edge turned 90 along Z (thickness on X, `tS`), `h` tall. */
function drawer(h: number, tFB: number, tS: number, iw = 12, id = 16) {
  const fb = (id_: string, z: number) => createBoard({ id: id_, name: id_, posture: 'on-edge', rotation: 0, length: iw + 2 * tS, width: h, thickness: tFB, position: [0, 0, z] });
  const side = (id_: string, x: number) => createBoard({ id: id_, name: id_, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0] });
  return { f: fb('f', 0), b: fb('b', id + tFB), l: side('l', 0), r: side('r', iw + tS) };
}
/** Dovetail all four corners of a drawer: tails on the sides (their run axis Z ranks first), or on Front/Back when swapped. */
function dovetailedDrawer(h: number, N: number, s: number, p: number, swap = false, tFB = 0.75, tS = 0.5) {
  let { f, b, l, r } = drawer(h, tFB, tS);
  const corners: Corner[] = [];
  for (const [fbKey, sKey] of [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']] as const) {
    const parts = { f, b, l, r };
    const fbPart = parts[fbKey], sPart = parts[sKey];
    const c = swap ? dovetail(fbPart, 'length', sPart, 'length', N, s, p) : dovetail(sPart, 'length', fbPart, 'length', N, s, p);
    const [nfb, ns] = swap ? [c.tails, c.pins] : [c.pins, c.tails];
    if (fbKey === 'f') f = nfb; else b = nfb;
    if (sKey === 'l') l = ns; else r = ns;
    corners.push(c);
  }
  // Re-read each corner off the FINAL parts (each part carries both its ends' dovetails).
  const final = { f, b, l, r };
  const pairs = [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']] as const;
  return {
    parts: [f, b, l, r],
    corners: corners.map((c, i) => {
      const [fbKey, sKey] = pairs[i]!;
      return swap ? { ...c, tails: final[fbKey], pins: final[sKey] } : { ...c, tails: final[sKey], pins: final[fbKey] };
    }),
  };
}

/** A carcase corner, the tail part turned 90° about its run axis from the drawer's: a FLAT top (length X, width Z = J,
 *  thickness Y) into an UPRIGHT side turned 90 (thickness X, length Y, width Z REVERSED, so J runs the other way in the
 *  world on one part). Swapped: the side takes the tails. */
function carcase(H: number, N: number, s: number, p: number, swap = false): Corner {
  const tTop = 0.75, tSide = 0.625, hSide = 20;
  const top = createBoard({ id: 'top', name: 'Top', posture: 'flat', rotation: 0, length: 18, width: H, thickness: tTop, position: [0, hSide - tTop, 0] });
  const side = createBoard({ id: 'side', name: 'Side', posture: 'upright', rotation: 90, length: hSide, width: H, thickness: tSide, position: [0, 0, 0] });
  return swap ? dovetail(side, 'length', top, 'length', N, s, p) : dovetail(top, 'length', side, 'length', N, s, p);
}

/** A corner where each part runs in along its WIDTH (J = the length, vertical): two upright parts, the second turned 90.
 *  The pins' square span is `through: 'width'`. */
function widthCorner(H: number, N: number, s: number, p: number, swap = false): Corner {
  const tA = 0.5, tB = 0.75;
  const a = createBoard({ id: 'a', name: 'A', posture: 'upright', rotation: 0, length: H, width: 10, thickness: tA, position: [0, 0, 0] });
  const b = createBoard({ id: 'b', name: 'B', posture: 'upright', rotation: 90, length: H, width: 8, thickness: tB, position: [0, 0, 0] });
  return swap ? dovetail(b, 'width', a, 'width', N, s, p) : dovetail(a, 'width', b, 'width', N, s, p);
}

const LAYOUTS: [number, number, number][] = [[6, 4, 8], [4, 3, 6], [3, 1, 8], [152 / 25.4, 4, 7]];
const PINS = [['imperial', pinWidth(IMPERIAL)], ['metric', pinWidth(METRIC)]] as const;

describe('dovetails: the partition (spec §10) — two parts\' wood in the corner square is exactly the square', () => {
  for (const [H, N, s] of LAYOUTS) {
    for (const [units, p] of PINS) {
      for (const swap of [false, true]) {
        const tag = `H ${H.toFixed(4)}, ${N} tails, 1:${s}, ${units} pin${swap ? ', roles swapped' : ''}`;
        it(`a drawer's four corners: ${tag}`, () => {
          for (const c of dovetailedDrawer(H, N, s, p, swap).corners) expectPartition(c);
        });
        it(`a carcase corner, the tail part turned 90° about its run axis: ${tag}`, () => expectPartition(carcase(H, N, s, p, swap)));
        it(`a corner run in along the WIDTH (pins through: 'width'): ${tag}`, () => {
          const c = widthCorner(H, N, s, p, swap);
          expect(geometryBoard(c.pins).curves.filter(squareSpan).every((v) => v.through === 'width')).toBe(true);
          expectPartition(c);
        });
      }
    }
  }
  it('the fixtures cover both ends, both outside faces, both run dimensions and a J reversed in the world', () => {
    const all = [
      ...dovetailedDrawer(6, 4, 8, 0.25).corners, ...dovetailedDrawer(6, 4, 8, 0.25, true).corners,
      carcase(6, 4, 8, 0.25), carcase(6, 4, 8, 0.25, true), widthCorner(6, 4, 8, 0.25), widthCorner(6, 4, 8, 0.25, true),
    ];
    const ds = all.flatMap((c) => [...c.tails.dovetails!, ...c.pins.dovetails!]);
    expect(new Set(ds.map((d) => d.end))).toEqual(new Set(['min', 'max']));
    expect(new Set(ds.filter((d) => d.role === 'pins').map((d) => d.outside))).toEqual(new Set(['min', 'max']));
    expect(new Set(ds.map((d) => d.dim))).toEqual(new Set(['length', 'width']));
    // The carcase: the top's J (width) runs +Z; the side's J (width) runs −Z.
    const c = carcase(6, 4, 8, 0.25);
    const jWorld = (b: Board) => axisFrame(b).find((a) => a.dim === 'width')!;
    expect(jWorld(c.tails).reversed).not.toBe(jWorld(c.pins).reversed);
  });
});

// ---- One drawer for the rest ---------------------------------------------------------------------------------------

const H = 6, N = 4, S = 8, P = 0.25;
const D = dovetailedDrawer(H, N, S, P);
const [front, , left] = D.parts as [Board, Board, Board, Board];
const plain = (b: Board) => withDovetails(b, []);

describe('dovetails: view curves (geometryBoard)', () => {
  it('a dovetail-free part is its own geometry view; a dovetailed one appends one square-span curve per socket', () => {
    const pl = plain(left);
    expect(geometryBoard(pl)).toBe(pl);
    const v = geometryBoard(left);
    // Two ends × (N + 1) pin sockets on the tails part; two ends × N tail sockets on the pins part.
    expect(v.curves).toHaveLength(2 * (N + 1));
    expect(geometryBoard(front).curves).toHaveLength(2 * N);
    expect(v.curves.every((c) => squareSpan(c) && c.id.startsWith('dovetail/') && c.through === 'thickness')).toBe(true);
    expect(geometryBoard(v)).toBe(v);
  });
  it('every boundary is the layout\'s: the tails curve\'s end-face points are dovetailLayout(...).bounds', () => {
    const { bounds } = dovetailLayout(H, N, S, P);
    const v = geometryBoard(left);
    const d = left.dovetails![0]!;
    const e = d.end === 'max' ? left.length : 0;
    const atEnd = v.curves.filter((c) => c.id.startsWith(`dovetail/${d.id}/`))
      .flatMap((c) => [c.start, ...c.segments.map((g) => g.to)]).filter((q) => q[0] === e).map((q) => q[1]);
    expect([...new Set(atEnd)].sort((x, y) => x - y)).toEqual(bounds);
  });
  it('geometryKey and boardUVSignature read the dovetail (inv 15)', () => {
    expect(boardUVSignature(left)).not.toBe(boardUVSignature(plain(left)));
    expect(geometryKey(left)).not.toBe(geometryKey(plain(left)));
    expect(geometryKey(left)).toContain('dovetail/');
  });
  it('a FAULTED dovetail builds nothing: the view is the part itself and the bodies are the plain twin\'s', () => {
    for (const bad of [{ slope: 20 }, { count: 0 }, { count: 12 }, { depth: left.length }]) {
      const b = withDovetails(plain(left), [{ ...left.dovetails![0]!, ...bad }]);
      expect(dovetailFaults(b, b.dovetails![0]!).length).toBeGreaterThan(0);
      expect(geometryBoard(b)).toBe(b);
      expect(boardBodies(b)).toEqual(boardBodies(plain(left)));
    }
  });
});

describe('dovetails: bodies and mesh', () => {
  it('every body of a tails part and a pins part is convex', () => {
    for (const b of [left, front, carcase(6, 4, 8, 0.25).pins, widthCorner(6, 4, 8, 0.25).pins]) {
      const bodies = boardBodies(b);
      expect(bodies.length).toBeGreaterThan(1);
      for (const body of bodies) {
        const verts = body.faces.flatMap((f) => f.verts);
        for (const f of body.faces) {
          const v0 = f.verts[0]!;
          for (const v of verts) expect((v[0]! - v0[0]!) * f.n[0] + (v[1]! - v0[1]!) * f.n[1] + (v[2]! - v0[2]!) * f.n[2]).toBeLessThanOrEqual(1e-9);
        }
      }
    }
  });
  it('the mesh is watertight (curvesWatertight\'s check) for a tails part and a pins part', () => {
    for (const b of [left, front, widthCorner(6, 4, 8, 0.25).pins]) {
      const r = unmatchedEdges(b);
      expect(r.triangles).toBeGreaterThan(0);
      expect(r.unmatched).toBe(0);
    }
  });
});

describe('dovetails: readers that skip squareSpan curves see NO curve on a dovetailed part', () => {
  it('cut-list curve lines and signature, part-diagram curves, feature keys', () => {
    for (const b of [left, front]) {
      expect(curveLines(b, IMPERIAL)).toEqual([]);
      expect(curveLineEntries(b, IMPERIAL)).toEqual([]);
      for (const v of buildDiagrams(b, IMPERIAL)) {
        expect(v.curves).toEqual([]);
        expect(v.curveLines).toEqual([]);
      }
      expect(partFeatures(b, IMPERIAL).filter((f) => f.key.includes(':curve:'))).toEqual([]);
    }
    // curveSignature: a view curve's values carry `span:`; the row key carries none.
    const rows = buildCutList(flatDocument({ ...createDocument('Drawer'), boards: D.parts })).groups.flatMap((g) => g.rows);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.key).not.toContain('span:');
  });
  it('holeFaults.intoCurve: a bore in a pin socket of the tails part meets no curve', () => {
    const d = left.dovetails!.find((x) => x.end === 'max')!;
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'min', diameter: 0.1, depth: 'through', along: 'length', alongFrom: 'min', station: left.length - d.depth / 2, count: 1, pitch: 0, acrossFrom: 'min', inset: H / 2 };
    const b = { ...left, holes: [row] };
    const hs = boardHoles(b);
    expect(hs).toHaveLength(1);
    // Not vacuous: the bore's centre is in the socket (air).
    expect(stockProbe(geometryBoard(b))({ length: hs[0]!.centre[0], width: hs[0]!.centre[1], thickness: left.thickness / 2 })).toBe(false);
    expect(intoCurve(b, hs[0]!)).toBeNull();
  });
});

describe('dovetails: drawings', () => {
  // No drawing code knows about dovetails: `curveDrawEdges` sets an edge's `curve` (the tag's source) only on an ARC chord, and
  // `silhouetteLines` draws only at a SMOOTH outline vertex; a dovetail's outlines are all straight, so neither ever fires
  // (Task 3: a `tenonUntagged`-style exclusion was written, mutation-tested — removing it kept this green — and dropped as dead).
  it('drawView of a dovetailed drawer tags no segment with a curve feature (edges and silhouettes)', () => {
    for (const view of [FRONT, SIDE, TOP, ISO]) {
      const d = drawView(D.parts, view);
      const segs = [...d.visible, ...d.hidden];
      expect(segs.length).toBeGreaterThan(0);
      expect(segs.filter((s) => s.feature?.includes(':curve:'))).toEqual([]);
    }
  });
  it('the dovetailed parts draw their sockets: the tails part draws more lines than its plain twin', () => {
    const lines = (b: Board) => drawView([b], ISO).visible.length;
    expect(lines(left)).toBeGreaterThan(lines(plain(left)));
  });
});

describe('dovetails: snap points (spec §3.5: tail and pin corners at the outside plane; nothing in air)', () => {
  // The left side: on edge, turned 90 (thickness on X REVERSED by on-edge's hand fix, width up Y, length on Z reversed),
  // at the origin, 1/2" thick. Its front end (length = L) is at z = 0. Hand-derived (snapPoints' per-file rule): a tail
  // corner at the end face, J (width) = p = 1/4, thickness 0 → world (t − 0, 1/4, L − L) = (1/2, 1/4, 0).
  const pts = boardSnapPoints(left);
  const has = (at: Vec) => pts.some((q) => q.at.every((v, i) => Math.abs(v - at[i]!) <= 1e-9));
  it('a tails part offers the end-face tail corners (hand-derived, a turned on-edge pose)', () => {
    expect(axisFrame(left)[0]).toEqual({ dim: 'thickness', reversed: true });
    expect(has([0.5, 0.25, 0])).toBe(true);
    expect(pts.find((q) => q.at.every((v, i) => Math.abs(v - [0.5, 0.25, 0][i]!) <= 1e-9))!.kind).toBe('corner');
    // Every tail edge, both faces, both ends.
    const { bounds } = dovetailLayout(H, N, S, P);
    for (const z of [0, left.length]) for (const x of [0, 0.5]) for (const j of bounds.slice(1, -1)) expect(has([x, j, z])).toBe(true);
  });
  it('none in a socket: the end face\'s centre and its box corners are air, and every point offered is on stock', () => {
    expect(has([0.25, H / 2, 0])).toBe(false); // the end face's centre: in the middle pin's socket (N = 4)
    expect(has([0, 0, 0])).toBe(false); // the box corner: in a half pin's socket
    const probe = stockProbe(geometryBoard(left));
    for (const q of pts) expect(probe(local(left, q.at) as never)).toBe(true);
  });
  it('a pins part offers each pin\'s narrow corners on its outside face (end and baseline)', () => {
    const d = front.dovetails!.find((x) => x.end === 'min')!;
    const { bounds } = dovetailLayout(H, N, S, P);
    const fp = boardSnapPoints(front);
    const vo = d.outside === 'max' ? front.thickness : 0;
    for (const j of bounds.slice(1, -1)) {
      for (const run of [0, d.depth]) {
        const w = toWorld(front, { length: run, width: j, thickness: vo });
        expect(fp.some((q) => q.at.every((v, i) => Math.abs(v - w[i]!) <= 1e-9))).toBe(true);
      }
    }
  });
  it('a dovetail-free part\'s snap points are unchanged by the code path (no corners added)', () => {
    expect(boardSnapPoints(plain(left)).length).toBeLessThan(pts.length);
  });
});

describe('dovetails: section caps (each axis, through the joint zone)', () => {
  const capArea = (cap: { pieces: V3[][] } | null) => (cap ? cap.pieces.reduce((s, poly) => s + polyArea(poly), 0) : 0);
  /** The bodies' own cross-section at world `axis` = `at`: each world body clipped there, its faces lying ON the plane. */
  function bodiesSection(b: Board, k: number, at: number): number {
    const n: V3 = [0, 0, 0]; n[k] = 1;
    let area = 0;
    for (const f of worldFaces(b)) {
      for (const face of clipAll(f, [{ n, d: -at }])) if (face.verts.every((v) => Math.abs(v[k]! - at) <= 1e-9)) area += polyArea(face.verts);
    }
    return area;
  }
  const AXES: SectionAxis[] = ['side', 'top', 'front'];
  function check(b: Board, dim: Dimension, localAt: number, expected: number) {
    const k = axisFrame(b).findIndex((a) => a.dim === dim);
    const probe = { length: b.length / 3, width: b.width / 3, thickness: b.thickness / 3, [dim]: localAt } as Record<Dimension, number>;
    const at = toWorld(b, probe)[k]!;
    const s: Section = { axis: AXES[k]!, at, flip: false };
    const cap = sectionCaps(b, s);
    expect(Math.abs(capArea(cap) - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
    expect(Math.abs(bodiesSection(b, k, at) - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
    // No cap lies in a socket: each piece's centroid is on stock.
    const air = stockProbe(geometryBoard(b));
    for (const poly of cap!.pieces) {
      const c = [0, 1, 2].map((i) => poly.reduce((sum, v) => sum + v[i]!, 0) / poly.length);
      expect(air(local(b, c) as never)).toBe(true);
    }
  }
  const { Te } = dovetailLayout(H, N, S, P);
  it('the tails part: across its run inside the joint, across its thickness, and across J through a pin socket', () => {
    const d = left.dovetails!.find((x) => x.end === 'max')!;
    const x = d.depth / 3; // into the joint from the end face
    check(left, 'length', left.length - x, left.thickness * N * (Te - (2 * x) / S));
    // Across the thickness: the face minus every pin socket (trapezoids) at both ends.
    const w = d.depth / S;
    const sockets = 2 * ((P + (P + w)) / 2) * d.depth + (N - 1) * ((P + (P + 2 * w)) / 2) * d.depth;
    check(left, 'thickness', left.thickness / 2, left.length * H - 2 * sockets);
    // Across J at the middle pin's centre (H / 2): its socket runs the whole depth at both ends.
    check(left, 'width', H / 2, left.thickness * (left.length - 2 * d.depth));
  });
  it('the pins part: across its thickness, across its run inside the joint, and across J through a tail socket', () => {
    const d = front.dovetails!.find((x) => x.end === 'min')!;
    const T = front.thickness;
    const x = T / 4; // across the thickness from the outside face
    check(front, 'thickness', d.outside === 'min' ? x : T - x, front.length * H - 2 * d.depth * N * (Te - (2 * x) / S));
    check(front, 'length', d.depth / 2, H * T - N * ((Te + (Te - (2 * T) / S)) / 2) * T);
    const tailCentre = P + Te / 2;
    check(front, 'width', tailCentre, T * (front.length - 2 * d.depth));
  });
});

// ---- Perf (spec §10, inv 50: the MINIMUM of 9 runs; the bound lowered only, never raised) --------------------------

// 3 × the measured median of the minimum-of-9 (see the describe's comment).
const PERF_BOUND = 23;

describe('dovetails perf: a dovetailed drawer rebuilds inside a frame', () => {
  /**
   * Rebuilding the bodies and edges of a dovetailed drawer's four parts (`boardBodies` + `boardEdges`), the cache bypassed
   * (each run's parts are NEW objects with the length moved by a micro-inch, so neither `geometryBoard`'s memo nor
   * `partGeometry`'s key is hit). Measured 2026-10-27 (this file alone, `-t perf`, `uptime` 1-min load 1.15, no browser),
   * the minimum of 9 over seven runs: 11.91, 7.18, 7.56, 8.01, 7.60, 6.96, 8.22 ms — median 7.60 → 3× = 22.8 → 23 ms.
   * Lowered only, never raised (inv 50).
   */
  let tick = 0;
  const rebuild = () => {
    tick += 1;
    const parts = dovetailedDrawer(H, N, S, P).parts.map((b) => ({ ...b, length: b.length + tick * 1e-6 }));
    const start = performance.now();
    for (const b of parts) { boardBodies(b); boardEdges(b); }
    return performance.now() - start;
  };
  it(`at most ${PERF_BOUND} ms (the minimum of 9)`, () => {
    for (let i = 0; i < 3; i += 1) rebuild();
    const min = Math.min(...Array.from({ length: 9 }, rebuild));
    expect(min).toBeLessThanOrEqual(PERF_BOUND);
  });
});


// ---- Half-blind (half-blind dovetails spec §3.4, §10; Task 1, the proof) -------------------------------------------

/** A half-blind drawer's four corners (`halfBlindCorner`, by hand): tails on the sides, or on Front/Back when swapped. Each
 *  corner is re-read off the FINAL parts (each part carries both its ends' dovetails). */
function halfBlindDrawer(h: number, N: number, s: number, p: number, lap: number, swap = false, tFB = 0.75, tS = 0.5) {
  let { f, b, l, r } = drawer(h, tFB, tS);
  const raw: HalfBlindCorner[] = [];
  const pairs = [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']] as const;
  for (const [fbKey, sKey] of pairs) {
    const parts = { f, b, l, r };
    const fbPart = parts[fbKey], sPart = parts[sKey];
    const c = swap ? halfBlindCorner(fbPart, 'length', sPart, 'length', N, s, p, lap) : halfBlindCorner(sPart, 'length', fbPart, 'length', N, s, p, lap);
    const [nfb, ns] = swap ? [c.tails, c.pins] : [c.pins, c.tails];
    if (fbKey === 'f') f = nfb; else b = nfb;
    if (sKey === 'l') l = ns; else r = ns;
    raw.push(c);
  }
  const final = { f, b, l, r };
  return {
    parts: [f, b, l, r],
    corners: raw.map((c, i) => {
      const [fbKey, sKey] = pairs[i]!;
      return swap ? { ...c, tails: final[fbKey], pins: final[sKey] } : { ...c, tails: final[sKey], pins: final[fbKey] };
    }),
  };
}
/** `carcase`'s twin, half-blind: the tail part turned 90° about its run axis from the drawer's. */
function halfBlindCarcase(H: number, N: number, s: number, p: number, lap: number, swap = false): HalfBlindCorner {
  const tTop = 0.75, tSide = 0.625, hSide = 20;
  const top = createBoard({ id: 'top', name: 'Top', posture: 'flat', rotation: 0, length: 18, width: H, thickness: tTop, position: [0, hSide - tTop, 0] });
  const side = createBoard({ id: 'side', name: 'Side', posture: 'upright', rotation: 90, length: hSide, width: H, thickness: tSide, position: [0, 0, 0] });
  return swap ? halfBlindCorner(side, 'length', top, 'length', N, s, p, lap) : halfBlindCorner(top, 'length', side, 'length', N, s, p, lap);
}
/** `widthCorner`'s twin, half-blind: each part runs in along its WIDTH (pins through: 'width'). */
function halfBlindWidthCorner(H: number, N: number, s: number, p: number, lap: number, swap = false): HalfBlindCorner {
  const tA = 0.5, tB = 0.75;
  const a = createBoard({ id: 'a', name: 'A', posture: 'upright', rotation: 0, length: H, width: 10, thickness: tA, position: [0, 0, 0] });
  const b = createBoard({ id: 'b', name: 'B', posture: 'upright', rotation: 90, length: H, width: 8, thickness: tB, position: [0, 0, 0] });
  return swap ? halfBlindCorner(b, 'width', a, 'width', N, s, p, lap) : halfBlindCorner(a, 'width', b, 'width', N, s, p, lap);
}
const expectHalfBlind = (c: HalfBlindCorner) => {
  expectCornerPartition(c.tails, c.pins, c.box);
  expectLapSlab(c.tails, c.pins, c.slab);
};

const LAPS = [0.25, 3 / 16, 6 / 25.4];

describe('half-blind: the partition with a lap (spec §3.4, §10)', () => {
  for (const [H_, N_, s] of LAYOUTS) {
    for (const lap of LAPS) {
      for (const swap of [false, true]) {
        const tag = `H ${H_.toFixed(4)}, ${N_} tails, 1:${s}, lap ${lap.toFixed(4)}${swap ? ', roles swapped' : ''}`;
        it(`a drawer's four corners: ${tag}`, () => {
          for (const c of halfBlindDrawer(H_, N_, s, P, lap, swap).corners) expectHalfBlind(c);
        });
        it(`a carcase corner, the tail part turned 90° about its run axis: ${tag}`, () => expectHalfBlind(halfBlindCarcase(H_, N_, s, P, lap, swap)));
        it(`a corner run in along the WIDTH (pins through: 'width'): ${tag}`, () => {
          const c = halfBlindWidthCorner(H_, N_, s, P, lap, swap);
          expect(geometryBoard(c.pins).curves.filter(squareSpan).every((v) => v.through === 'width')).toBe(true);
          expectHalfBlind(c);
        });
      }
    }
  }
  it('the fixtures cover both ends, both outside faces, both run dimensions, a J reversed in the world, and both world sides of the shortened end', () => {
    const all = [
      ...halfBlindDrawer(6, 4, 8, 0.25, 0.25).corners, ...halfBlindDrawer(6, 4, 8, 0.25, 0.25, true).corners,
      halfBlindCarcase(6, 4, 8, 0.25, 0.25), halfBlindCarcase(6, 4, 8, 0.25, 0.25, true),
      halfBlindWidthCorner(6, 4, 8, 0.25, 0.25), halfBlindWidthCorner(6, 4, 8, 0.25, 0.25, true),
    ];
    const ds = all.flatMap((c) => [...c.tails.dovetails!, ...c.pins.dovetails!]);
    expect(new Set(ds.map((d) => d.end))).toEqual(new Set(['min', 'max']));
    expect(new Set(ds.filter((d) => d.role === 'pins').map((d) => d.outside))).toEqual(new Set(['min', 'max']));
    expect(new Set(ds.map((d) => d.dim))).toEqual(new Set(['length', 'width']));
    expect(ds.every((d) => d.lap === 0.25)).toBe(true);
    // The slab lies on the world-min side of the corner box on some corners and the world-max side on others.
    const sides = new Set(all.map((c) => {
      const k = [0, 1, 2].find((i) => c.slab.min[i] !== c.box.min[i] || c.slab.max[i] !== c.box.max[i])!;
      return c.slab.max[k] === c.box.min[k] ? 'min' : 'max';
    }));
    expect(sides).toEqual(new Set(['min', 'max']));
  });
});

// One half-blind drawer for the rest: tails on the sides, the front and back the pins parts.
const LAP = 0.25;
const HB = halfBlindDrawer(H, N, S, P, LAP);
const [hbFront, hbBack] = HB.parts as [Board, Board, Board, Board];

describe('half-blind: view curves, bodies and mesh', () => {
  it('a half-blind pins socket\'s outline runs from the lap plane to the inside face (same span and ids as through)', () => {
    const d = hbFront.dovetails!.find((x) => x.end === 'min')!;
    const T = hbFront.thickness;
    const vo = d.outside === 'max' ? T : 0, vi = d.outside === 'max' ? 0 : T;
    const vl = d.outside === 'max' ? T - LAP : LAP;
    const curves = geometryBoard(hbFront).curves.filter((c) => c.id.startsWith(`dovetail/${d.id}/`));
    expect(curves).toHaveLength(N);
    for (const c of curves) {
      const vs = new Set([c.start, ...c.segments.map((g) => g.to)].map((q) => q[1]));
      expect(vs).toEqual(new Set([vl, vi]));
      expect(vs.has(vo)).toBe(false);
    }
  });
  it('every body of a half-blind pins part is convex', () => {
    for (const b of [hbFront, hbBack, halfBlindCarcase(6, 4, 8, 0.25, 3 / 16).pins, halfBlindWidthCorner(6, 4, 8, 0.25, 6 / 25.4).pins, halfBlindDrawer(6, 4, 8, 0.25, 0.25, true).parts[2]!]) {
      expect(builtDovetails(b).some((d) => d.role === 'pins' && d.lap !== undefined)).toBe(true);
      const bodies = boardBodies(b);
      expect(bodies.length).toBeGreaterThan(1);
      for (const body of bodies) {
        const verts = body.faces.flatMap((f) => f.verts);
        for (const f of body.faces) {
          const v0 = f.verts[0]!;
          for (const v of verts) expect((v[0]! - v0[0]!) * f.n[0] + (v[1]! - v0[1]!) * f.n[1] + (v[2]! - v0[2]!) * f.n[2]).toBeLessThanOrEqual(1e-9);
        }
      }
    }
  });
  it('the mesh is watertight (curvesWatertight\'s check) for half-blind pins parts and their tails partners', () => {
    for (const b of [...HB.parts, halfBlindCarcase(6, 4, 8, 0.25, 3 / 16).pins, halfBlindWidthCorner(6, 4, 8, 0.25, 6 / 25.4).pins, halfBlindDrawer(152 / 25.4, 4, 7, 0.25, 6 / 25.4, true).parts[3]!]) {
      const r = unmatchedEdges(b);
      expect(r.triangles).toBeGreaterThan(0);
      expect(r.unmatched).toBe(0);
    }
  });
});

describe('half-blind: section caps through the joint zone (each axis)', () => {
  const capArea = (cap: { pieces: V3[][] } | null) => (cap ? cap.pieces.reduce((s, poly) => s + polyArea(poly), 0) : 0);
  function bodiesSection(b: Board, k: number, at: number): number {
    const n: V3 = [0, 0, 0]; n[k] = 1;
    let area = 0;
    for (const f of worldFaces(b)) {
      for (const face of clipAll(f, [{ n, d: -at }])) if (face.verts.every((v) => Math.abs(v[k]! - at) <= 1e-9)) area += polyArea(face.verts);
    }
    return area;
  }
  const AXES: SectionAxis[] = ['side', 'top', 'front'];
  function check(b: Board, dim: Dimension, localAt: number, expected: number) {
    const k = axisFrame(b).findIndex((a) => a.dim === dim);
    const probe = { length: b.length / 3, width: b.width / 3, thickness: b.thickness / 3, [dim]: localAt } as Record<Dimension, number>;
    const at = toWorld(b, probe)[k]!;
    const cap = sectionCaps(b, { axis: AXES[k]!, at, flip: false });
    expect(Math.abs(capArea(cap) - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
    expect(Math.abs(bodiesSection(b, k, at) - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
    const air = stockProbe(geometryBoard(b));
    for (const poly of cap!.pieces) {
      const c = [0, 1, 2].map((i) => poly.reduce((sum, v) => sum + v[i]!, 0) / poly.length);
      expect(air(local(b, c) as never)).toBe(true);
    }
  }
  const { Te } = dovetailLayout(H, N, S, P);
  it('the pins part: across its thickness in the lap and behind it, across its run inside the joint, across J through a tail socket', () => {
    const d = hbFront.dovetails!.find((x) => x.end === 'min')!;
    const T = hbFront.thickness;
    const X = T - LAP;
    const fromOutside = (x: number) => (d.outside === 'min' ? x : T - x);
    // In the lap: the whole face, uncut.
    check(hbFront, 'thickness', fromOutside(LAP / 2), hbFront.length * H);
    // Behind the lap, y = x − lap from the lap plane: each socket Te − 2y/S wide, `depth` long, N per end, two ends.
    const x = LAP + X / 3;
    check(hbFront, 'thickness', fromOutside(x), hbFront.length * H - 2 * d.depth * N * (Te - (2 * (x - LAP)) / S));
    // Across the run inside the joint: the section minus N trapezoids X deep.
    check(hbFront, 'length', d.depth / 2, H * T - N * ((Te + (Te - (2 * X) / S)) / 2) * X);
    // Across J at a tail's centre: the socket at each end is X thick, `depth` long.
    check(hbFront, 'width', P + Te / 2, T * hbFront.length - 2 * d.depth * X);
  });
});

describe('half-blind: edges and snap points (the lap is unbroken; corners on the lap plane)', () => {
  const d = hbFront.dovetails!.find((x) => x.end === 'min')!;
  const T = hbFront.thickness;
  const vo = d.outside === 'max' ? T : 0;
  const vl = d.outside === 'max' ? T - LAP : LAP;
  const { bounds } = dovetailLayout(H, N, S, P);
  const inZone = (q: Record<Dimension, number>) => q.length <= d.depth + 1e-9 || q.length >= hbFront.length - d.depth - 1e-9;
  it('no edge lies on the outside face except the part\'s own outline', () => {
    const segs = boardEdges(hbFront);
    const onFace = segs.filter(([a, b]) => near(a.thickness, vo) && near(b.thickness, vo));
    expect(onFace.length).toBeGreaterThan(0);
    const onOutline = ([a, b]: (typeof segs)[number]) =>
      (near(a.length, 0) && near(b.length, 0)) || (near(a.length, hbFront.length) && near(b.length, hbFront.length))
      || (near(a.width, 0) && near(b.width, 0)) || (near(a.width, H) && near(b.width, H));
    expect(onFace.filter((s) => !onOutline(s))).toEqual([]);
    // Not vacuous: the through twin draws its sockets on that face.
    const through = withDovetails(hbFront, hbFront.dovetails!.map(({ lap: _l, ...x }) => x));
    expect(boardEdges(through).filter(([a, b]) => near(a.thickness, vo) && near(b.thickness, vo) && !onOutline([a, b])).length).toBeGreaterThan(0);
  });
  it('no snap point on the outside face inside the joint zone (off the outline); each pins corner on the lap plane or the inside face', () => {
    const pts = boardSnapPoints(hbFront).map((q) => local(hbFront, q.at));
    const onFace = pts.filter((q) => near(q.thickness, vo) && inZone(q));
    for (const q of onFace) {
      expect(bounds.slice(1, -1).some((j) => near(q.width, j))).toBe(false);
      const interior = q.width > 1e-9 && q.width < H - 1e-9 && q.length > 1e-9 && q.length < hbFront.length - 1e-9;
      expect(interior).toBe(false);
    }
    const corners = dovetailCorners(hbFront, d);
    // fu 870 (dovetails spec, Amended 2026-11-29, DC-2): the wide corners on the lap plane, and the narrow ones on the inside
    // face, each at both run stations.
    expect(corners).toHaveLength(4 * (2 * N));
    expect(corners.filter((c) => c.thickness === vl)).toHaveLength(2 * (2 * N));
    expect(corners.filter((c) => c.thickness === (d.outside === 'max' ? 0 : T))).toHaveLength(2 * (2 * N));
    // Each one is offered.
    for (const c of corners) expect(pts.some((q) => DIMS3.every((k) => near(q[k], c[k])))).toBe(true);
  });
});
const DIMS3: Dimension[] = ['length', 'width', 'thickness'];

// ---- Helpers -------------------------------------------------------------------------------------------------------

function polyArea(poly: readonly (readonly number[])[]): number {
  const a: V3 = [0, 0, 0];
  for (let i = 1; i + 1 < poly.length; i += 1) {
    const p0 = poly[0]!, p1 = poly[i]!, p2 = poly[i + 1]!;
    const u = [p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!], v = [p2[0]! - p0[0]!, p2[1]! - p0[1]!, p2[2]! - p0[2]!];
    a[0] += u[1]! * v[2]! - u[2]! * v[1]!; a[1] += u[2]! * v[0]! - u[0]! * v[2]!; a[2] += u[0]! * v[1]! - u[1]! * v[0]!;
  }
  return Math.hypot(a[0], a[1], a[2]) / 2;
}

/** curvesWatertight.test.ts's check, restated (a test module is never imported): every DIRECTED edge of every triangle,
 *  at the Float32 numbers the GPU receives, matched by as many copies of its reverse. */
function unmatchedEdges(board: Board): { triangles: number; unmatched: number } {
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

// ---- Lipped (lipped fronts spec §3.2–§3.4; Task 1, the proof) -------------------------------------------------------

type Edges = 'min' | 'max' | 'both';

/** A lipped drawer's four corners (`lippedCorner`, by hand): tails on the sides, or on Front/Back when swapped. Each corner
 *  re-read off the FINAL parts. */
function lippedDrawer(h: number, N_: number, s: number, p: number, lap: number, lip: number, swap = false, tFB = 0.75, tS = 0.5, edges?: Edges) {
  let { f, b, l, r } = drawer(h, tFB, tS);
  const raw: LippedCorner[] = [];
  const pairs = [['f', 'l'], ['f', 'r'], ['b', 'l'], ['b', 'r']] as const;
  for (const [fbKey, sKey] of pairs) {
    const parts = { f, b, l, r };
    const fbPart = parts[fbKey], sPart = parts[sKey];
    const c = swap ? lippedCorner(fbPart, 'length', sPart, 'length', N_, s, p, lap, lip, edges) : lippedCorner(sPart, 'length', fbPart, 'length', N_, s, p, lap, lip, edges);
    const [nfb, ns] = swap ? [c.tails, c.pins] : [c.pins, c.tails];
    if (fbKey === 'f') f = nfb; else b = nfb;
    if (sKey === 'l') l = ns; else r = ns;
    raw.push(c);
  }
  const final = { f, b, l, r };
  return {
    parts: [f, b, l, r],
    corners: raw.map((c, i) => {
      const [fbKey, sKey] = pairs[i]!;
      return swap ? { ...c, tails: final[fbKey], pins: final[sKey] } : { ...c, tails: final[sKey], pins: final[fbKey] };
    }),
  };
}
function lippedCarcase(H_: number, N_: number, s: number, p: number, lap: number, lip: number, swap = false, edges?: Edges): LippedCorner {
  const tTop = 0.75, tSide = 0.625, hSide = 20;
  const top = createBoard({ id: 'top', name: 'Top', posture: 'flat', rotation: 0, length: 18, width: H_, thickness: tTop, position: [0, hSide - tTop, 0] });
  const side = createBoard({ id: 'side', name: 'Side', posture: 'upright', rotation: 90, length: hSide, width: H_, thickness: tSide, position: [0, 0, 0] });
  return swap ? lippedCorner(side, 'length', top, 'length', N_, s, p, lap, lip, edges) : lippedCorner(top, 'length', side, 'length', N_, s, p, lap, lip, edges);
}
function lippedWidthCorner(H_: number, N_: number, s: number, p: number, lap: number, lip: number, swap = false, edges?: Edges): LippedCorner {
  const tA = 0.5, tB = 0.75;
  const a = createBoard({ id: 'a', name: 'A', posture: 'upright', rotation: 0, length: H_, width: 10, thickness: tA, position: [0, 0, 0] });
  const b = createBoard({ id: 'b', name: 'B', posture: 'upright', rotation: 90, length: H_, width: 8, thickness: tB, position: [0, 0, 0] });
  return swap ? lippedCorner(b, 'width', a, 'width', N_, s, p, lap, lip, edges) : lippedCorner(a, 'width', b, 'width', N_, s, p, lap, lip, edges);
}

/** Each part's wood inside a world box, and the box's volume. */
function woodIn(b: Board, box: { min: Vec; max: Vec }): number {
  return worldFaces(b).map((f) => clipAll(f, boxPlanes(box))).reduce((sum, f) => sum + vol(f), 0);
}
const boxVolume = (box: { min: Vec; max: Vec }) => [0, 1, 2].reduce((v, i) => v * (box.max[i]! - box.min[i]!), 1);

const expectLipped = (c: LippedCorner) => {
  expectCornerPartition(c.tails, c.pins, c.box);
  expectLapSlab(c.tails, c.pins, c.slab);
  const R = boxVolume(c.rabbet);
  expect(R).toBeGreaterThan(0);
  // The end rabbet is air: neither part's wood.
  expect(woodIn(c.pins, c.rabbet) / R).toBeLessThanOrEqual(1e-9);
  expect(woodIn(c.tails, c.rabbet) / R).toBeLessThanOrEqual(1e-9);
  // The lip is the pins part's wood, whole.
  const V = boxVolume(c.lipBox);
  expect(Math.abs(woodIn(c.pins, c.lipBox) - V) / V).toBeLessThanOrEqual(1e-9);
};

const LIPS: [number, number][] = [[0.25, 0.25], [3 / 16, 5 / 16], [6 / 25.4, 6 / 25.4]];
const LIPPED_LAYOUTS: [number, number, number][] = [[6, 4, 8], [4, 3, 6], [152 / 25.4, 4, 7]];

describe('lipped: the partition, the lap slab, the empty rabbet and the whole lip (spec §3.2)', () => {
  for (const [H_, N_, s] of LIPPED_LAYOUTS) {
    for (const [lap, lip] of LIPS) {
      for (const swap of [false, true]) {
        const tag = `H ${H_.toFixed(4)}, ${N_} tails, 1:${s}, lap ${lap.toFixed(4)}, lip ${lip.toFixed(4)}${swap ? ', roles swapped' : ''}`;
        it(`a drawer's four corners: ${tag}`, () => {
          for (const c of lippedDrawer(H_, N_, s, P, lap, lip, swap).corners) expectLipped(c);
        });
        it(`a carcase corner, the tail part turned 90° about its run axis: ${tag}`, () => expectLipped(lippedCarcase(H_, N_, s, P, lap, lip, swap)));
        it(`a corner run in along the WIDTH: ${tag}`, () => {
          const c = lippedWidthCorner(H_, N_, s, P, lap, lip, swap);
          expect(geometryBoard(c.pins).curves.filter(squareSpan).filter((v) => !v.id.endsWith('/rabbet')).every((v) => v.through === 'width')).toBe(true);
          expectLipped(c);
        });
      }
    }
  }
  it('the fixtures cover both ends, both outside faces, both run dimensions, and both world sides of the grown end', () => {
    const all = [
      ...lippedDrawer(6, 4, 8, 0.25, 0.25, 0.25).corners, ...lippedDrawer(6, 4, 8, 0.25, 0.25, 0.25, true).corners,
      lippedCarcase(6, 4, 8, 0.25, 0.25, 0.25), lippedCarcase(6, 4, 8, 0.25, 0.25, 0.25, true),
      lippedWidthCorner(6, 4, 8, 0.25, 0.25, 0.25), lippedWidthCorner(6, 4, 8, 0.25, 0.25, 0.25, true),
    ];
    const ds = all.flatMap((c) => [...c.tails.dovetails!, ...c.pins.dovetails!]);
    expect(new Set(ds.map((d) => d.end))).toEqual(new Set(['min', 'max']));
    expect(new Set(ds.filter((d) => d.role === 'pins').map((d) => d.outside))).toEqual(new Set(['min', 'max']));
    expect(new Set(ds.map((d) => d.dim))).toEqual(new Set(['length', 'width']));
    expect(ds.every((d) => d.lap === 0.25 && d.lip === 0.25)).toBe(true);
    // The rabbet lies on the world-min side of the corner box on some corners and the world-max side on others.
    const sides = new Set(all.map((c) => {
      const k = [0, 1, 2].find((i) => c.rabbet.min[i] !== c.box.min[i] || c.rabbet.max[i] !== c.box.max[i])!;
      return c.rabbet.max[k] === c.box.min[k] ? 'min' : 'max';
    }));
    expect(sides).toEqual(new Set(['min', 'max']));
  });
});

// One lipped drawer for the rest: tails on the sides, the front and back the pins parts (3/4 thick, lap 1/4, lip 1/4).
const LIP = 0.25;
const LD = lippedDrawer(H, N, S, P, LAP, LIP);
const [ldFront, ldBack, ldLeft] = LD.parts as [Board, Board, Board, Board];
const HBT = halfBlindDrawer(H, N, S, P, LAP);

describe('lipped: view curves (hand-derived, spec §3.2)', () => {
  const d = ldFront.dovetails!.find((x) => x.end === 'min')!;
  const T = ldFront.thickness;
  const vi = d.outside === 'max' ? 0 : T;
  const vl = d.outside === 'max' ? T - LAP : LAP;
  it('the front grew by 2 lips and both its pins entries carry the lip', () => {
    expect(ldFront.length).toBe(HBT.parts[0]!.length + 2 * LIP);
    expect(ldFront.dovetails!.map((x) => x.lip)).toEqual([LIP, LIP]);
  });
  it('min end: N sockets from L + depth to L (square stops at both), the half-blind outline; one rabbet [0, L] x [inside, lap plane] through J', () => {
    const curves = geometryBoard(ldFront).curves.filter((c) => c.id.startsWith(`dovetail/${d.id}/`));
    expect(curves).toHaveLength(N + 1);
    const sockets = curves.filter((c) => !c.id.endsWith('/rabbet'));
    expect(sockets).toHaveLength(N);
    const hbSockets = geometryBoard(HBT.parts[0]!).curves.filter((c) => c.id.startsWith(`dovetail/${d.id}/`));
    for (const [i, c] of sockets.entries()) {
      expect(spanOf(c)).toEqual({ lo: LIP, hi: LIP + d.depth, stopLo: true, stopHi: true, square: true });
      expect(c.through).toBe('length');
      // The outline in (J, thickness) is half-blind's.
      expect([c.start, ...c.segments.map((g) => g.to)]).toEqual([hbSockets[i]!.start, ...hbSockets[i]!.segments.map((g) => g.to)]);
    }
    const rabbet = curves.find((c) => c.id === `dovetail/${d.id}/rabbet`)!;
    expect(rabbet.through).toBe('width');
    expect(spanOf(rabbet)).toEqual({ lo: 0, hi: H, stopLo: false, stopHi: false, square: true });
    const pts = [rabbet.start, ...rabbet.segments.map((g) => g.to)];
    expect(new Set(pts.map((q) => q[0]))).toEqual(new Set([0, LIP]));
    expect(new Set(pts.map((q) => q[1]))).toEqual(new Set([vi, vl]));
  });
  it('max end: sockets from E − L − depth to E − L; the rabbet [E − L, E]', () => {
    const e = ldFront.dovetails!.find((x) => x.end === 'max')!;
    const E = ldFront.length;
    const curves = geometryBoard(ldFront).curves.filter((c) => c.id.startsWith(`dovetail/${e.id}/`));
    for (const c of curves.filter((x) => !x.id.endsWith('/rabbet'))) {
      expect(spanOf(c)).toEqual({ lo: E - LIP - e.depth, hi: E - LIP, stopLo: true, stopHi: true, square: true });
    }
    const rabbet = curves.find((c) => c.id.endsWith('/rabbet'))!;
    expect(new Set([rabbet.start, ...rabbet.segments.map((g) => g.to)].map((q) => q[0]))).toEqual(new Set([E - LIP, E]));
  });
  it('the tails part builds exactly as its half-blind twin (its lip is a record): curves, zone and faults', () => {
    const hbLeft = HBT.parts[2]!;
    expect(geometryBoard(ldLeft).curves).toEqual(geometryBoard(hbLeft).curves);
    for (const [i, t] of ldLeft.dovetails!.entries()) {
      expect(t.lip).toBe(LIP);
      expect(dovetailZone(ldLeft, t)).toEqual(dovetailZone(hbLeft, hbLeft.dovetails![i]!));
      expect(dovetailFaults(ldLeft, t)).toEqual([]);
    }
  });
  it('geometryKey and boardUVSignature tell a lipped part from its half-blind twin (inv 15)', () => {
    const twin = withDovetails(ldFront, ldFront.dovetails!.map(({ lip: _l, ...x }) => x));
    expect(geometryKey(ldFront)).not.toBe(geometryKey(twin));
    expect(boardUVSignature(ldFront)).not.toBe(boardUVSignature(twin));
  });
  it('dovetailViewCurves of a through and a half-blind pins entry are unchanged (no rabbet without a lip)', () => {
    expect(geometryBoard(HBT.parts[0]!).curves.some((c) => c.id.endsWith('/rabbet'))).toBe(false);
    expect(geometryBoard(front).curves.some((c) => c.id.endsWith('/rabbet'))).toBe(false);
  });
});

describe('lipped: bodies and mesh', () => {
  const extra = [lippedCarcase(6, 4, 8, 0.25, 3 / 16, 5 / 16).pins, lippedWidthCorner(6, 4, 8, 0.25, 6 / 25.4, 6 / 25.4).pins, lippedDrawer(6, 4, 8, 0.25, 0.25, 0.25, true).parts[2]!];
  it('every body of a lipped pins part is convex', () => {
    for (const b of [ldFront, ldBack, ...extra]) {
      expect(builtDovetails(b).some((d) => d.role === 'pins' && d.lip !== undefined)).toBe(true);
      const bodies = boardBodies(b);
      expect(bodies.length).toBeGreaterThan(1);
      for (const body of bodies) {
        const verts = body.faces.flatMap((f) => f.verts);
        for (const f of body.faces) {
          const v0 = f.verts[0]!;
          for (const v of verts) expect((v[0]! - v0[0]!) * f.n[0] + (v[1]! - v0[1]!) * f.n[1] + (v[2]! - v0[2]!) * f.n[2]).toBeLessThanOrEqual(1e-9);
        }
      }
    }
  });
  it('the mesh is watertight (curvesWatertight\'s check) for lipped pins parts and their tails partners', () => {
    for (const b of [...LD.parts, ...extra, lippedDrawer(152 / 25.4, 4, 7, 0.25, 6 / 25.4, 6 / 25.4, true).parts[3]!]) {
      const r = unmatchedEdges(b);
      expect(r.triangles).toBeGreaterThan(0);
      expect(r.unmatched).toBe(0);
    }
  });
});

describe('lipped: section caps through the joint and the rabbet (each axis)', () => {
  const capArea = (cap: { pieces: V3[][] } | null) => (cap ? cap.pieces.reduce((s, poly) => s + polyArea(poly), 0) : 0);
  function bodiesSection(b: Board, k: number, at: number): number {
    const n: V3 = [0, 0, 0]; n[k] = 1;
    let area = 0;
    for (const f of worldFaces(b)) {
      for (const face of clipAll(f, [{ n, d: -at }])) if (face.verts.every((v) => Math.abs(v[k]! - at) <= 1e-9)) area += polyArea(face.verts);
    }
    return area;
  }
  const AXES: SectionAxis[] = ['side', 'top', 'front'];
  function check(b: Board, dim: Dimension, localAt: number, expected: number) {
    const k = axisFrame(b).findIndex((a) => a.dim === dim);
    const probe = { length: b.length / 3, width: b.width / 3, thickness: b.thickness / 3, [dim]: localAt } as Record<Dimension, number>;
    const at = toWorld(b, probe)[k]!;
    const cap = sectionCaps(b, { axis: AXES[k]!, at, flip: false });
    expect(Math.abs(capArea(cap) - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
    expect(Math.abs(bodiesSection(b, k, at) - expected)).toBeLessThanOrEqual(1e-9 * Math.max(1, expected));
    const air = stockProbe(geometryBoard(b));
    for (const poly of cap!.pieces) {
      const c = [0, 1, 2].map((i) => poly.reduce((sum, v) => sum + v[i]!, 0) / poly.length);
      expect(air(local(b, c) as never)).toBe(true);
    }
  }
  const { Te } = dovetailLayout(H, N, S, P);
  it('the pins part: across its thickness in the lap and behind it, across its run in the rabbet and in the joint, across J', () => {
    const d = ldFront.dovetails!.find((x) => x.end === 'min')!;
    const T = ldFront.thickness;
    const X = T - LAP;
    const Lf = ldFront.length;
    const fromOutside = (x: number) => (d.outside === 'min' ? x : T - x);
    // In the lap: the whole face, uncut.
    check(ldFront, 'thickness', fromOutside(LAP / 2), Lf * H);
    // Behind the lap: the sockets (N per end, `depth` long, Te − 2y/S wide) and the two rabbets (L × H each).
    const x = LAP + X / 3;
    check(ldFront, 'thickness', fromOutside(x), Lf * H - 2 * d.depth * N * (Te - (2 * (x - LAP)) / S) - 2 * LIP * H);
    // Across the run in the rabbet: only the lip, lap thick.
    check(ldFront, 'length', LIP / 2, H * LAP);
    check(ldFront, 'length', Lf - LIP / 3, H * LAP);
    // Across the run in the joint (behind the shoulder): the section minus N trapezoids X deep.
    check(ldFront, 'length', LIP + d.depth / 2, H * T - N * ((Te + (Te - (2 * X) / S)) / 2) * X);
    // Across J at a tail's centre: socket and rabbet, X thick, `depth + L` long at each end; at a half pin's centre, the rabbet only.
    check(ldFront, 'width', P + Te / 2, T * Lf - 2 * (d.depth + LIP) * X);
    check(ldFront, 'width', P / 2, T * Lf - 2 * LIP * X);
  });
});

describe('lipped: edges and snap points (the rabbet\'s three drawn edges; nothing in its air)', () => {
  const d = ldFront.dovetails!.find((x) => x.end === 'min')!;
  const T = ldFront.thickness;
  const vo = d.outside === 'max' ? T : 0;
  const vi = d.outside === 'max' ? 0 : T;
  const vl = d.outside === 'max' ? T - LAP : LAP;
  const { bounds } = dovetailLayout(H, N, S, P);
  const w = (T - LAP) / S;
  const segs = boardEdges(ldFront);
  const on = (run: number, t: number) => segs.filter(([a, b]) => near(a.length, run) && near(b.length, run) && near(a.thickness, t) && near(b.thickness, t));
  const covered = (ss: typeof segs) => ss.reduce((sum, [a, b]) => sum + Math.abs(b.width - a.width), 0);
  const insideAny = ([a, b]: (typeof segs)[number], spans: [number, number][]) =>
    spans.some(([lo, hi]) => Math.min(Math.max(a.width, b.width), hi) - Math.max(Math.min(a.width, b.width), lo) > 1e-9);
  const sockets: [number, number][] = Array.from({ length: N }, (_, k) => [bounds[2 * k + 1]!, bounds[2 * k + 2]!]);
  it('the end edge at the lap plane runs all of J', () => {
    expect(covered(on(0, vl))).toBeCloseTo(H, 9);
  });
  it('the shoulder edge at the lap plane runs between the sockets only (a socket\'s face there is coplanar with the rabbet floor)', () => {
    const ss = on(LIP, vl);
    expect(ss.length).toBeGreaterThan(0);
    expect(ss.filter((s) => insideAny(s, sockets))).toEqual([]);
    expect(covered(ss)).toBeCloseTo(H - sockets.reduce((sum, [a, c]) => sum + (c - a), 0), 9);
  });
  it('the shoulder edge at the inside face runs between the socket mouths only', () => {
    const mouths = sockets.map(([a, c]) => [a + w, c - w] as [number, number]);
    const ss = on(LIP, vi);
    expect(ss.length).toBeGreaterThan(0);
    expect(ss.filter((s) => insideAny(s, mouths))).toEqual([]);
    expect(covered(ss)).toBeCloseTo(H - mouths.reduce((sum, [a, c]) => sum + (c - a), 0), 9);
  });
  it('no edge on the air corner (end face × inside face), none in the rabbet\'s air, no facet line on the rabbet floor', () => {
    expect(on(0, vi)).toEqual([]);
    const lo = Math.min(vi, vl), hi = Math.max(vi, vl);
    for (const [a, b] of segs) {
      const m = { length: (a.length + b.length) / 2, width: (a.width + b.width) / 2, thickness: (a.thickness + b.thickness) / 2 };
      const inAir = m.length > 1e-9 && m.length < LIP - 1e-9 && m.thickness > lo + 1e-9 && m.thickness < hi - 1e-9;
      expect(inAir).toBe(false);
      // On the floor (the lap plane, between the end and the shoulder): only along J's own faces.
      if (near(a.thickness, vl) && near(b.thickness, vl) && Math.max(a.length, b.length) < LIP + 1e-9 && !(near(a.length, b.length) && (near(a.length, 0) || near(a.length, LIP)))) {
        expect((near(a.width, 0) && near(b.width, 0)) || (near(a.width, H) && near(b.width, H))).toBe(true);
      }
    }
  });
  it('no snap point on the outside face inside the run span (off the outline), none in the rabbet\'s air; the corners as dovetailCorners', () => {
    const pts = boardSnapPoints(ldFront).map((q) => local(ldFront, q.at));
    const span = d.depth + LIP;
    const inZone = (q: Record<Dimension, number>) => q.length <= span + 1e-9 || q.length >= ldFront.length - span - 1e-9;
    for (const q of pts.filter((x) => near(x.thickness, vo) && inZone(x))) {
      expect(bounds.slice(1, -1).some((j) => near(q.width, j))).toBe(false);
      const interior = q.width > 1e-9 && q.width < H - 1e-9 && q.length > 1e-9 && q.length < ldFront.length - 1e-9;
      expect(interior).toBe(false);
    }
    const lo = Math.min(vi, vl), hi = Math.max(vi, vl);
    for (const q of pts) {
      // Past the shoulder (or on the end face), on the inside of the lap plane: the rabbet's air.
      const behindLap = Math.abs(q.thickness - vl) > 1e-9 && q.thickness >= lo - 1e-9 && q.thickness <= hi + 1e-9;
      const air = (q.length < LIP - 1e-9 || q.length > ldFront.length - LIP + 1e-9) && behindLap;
      const airEdge = (near(q.length, 0) || near(q.length, ldFront.length)) && near(q.thickness, vi);
      expect(air || airEdge).toBe(false);
    }
    const corners = dovetailCorners(ldFront, d);
    expect(corners).toHaveLength(4 * (2 * N) + 6);
    const pt = (length: number, width: number, thickness: number) => ({ length, width, thickness });
    // fu 870 (dovetails spec, Amended 2026-11-29, DC-2): each socket's narrow corners on the inside face too, at the shoulder
    // and the baseline.
    const expected = [
      ...bounds.slice(1, -1).flatMap((j) => [pt(LIP, j, vl), pt(LIP + d.depth, j, vl)]),
      ...sockets.flatMap(([a, c]) => [a + w, c - w]).flatMap((j) => [pt(LIP, j, vi), pt(LIP + d.depth, j, vi)]),
      ...[0, H].flatMap((j) => [pt(0, j, vl), pt(LIP, j, vi), pt(LIP, j, vl)]),
    ];
    const key = (c: Record<Dimension, number>) => DIMS3.map((k) => c[k]).join(',');
    expect(corners.map(key).sort()).toEqual(expected.map(key).sort());
    for (const c of corners) expect(pts.some((q) => DIMS3.every((k) => near(q[k], c[k])))).toBe(true);
    // Never the air corner.
    expect(corners.some((c) => near(c.length, 0) && near(c.thickness, vi))).toBe(false);
    const probe = stockProbe(geometryBoard(ldFront));
    for (const q of pts) expect(probe(q as never)).toBe(true);
  });
});

// ---- Lips on the edges (lipped fronts spec §3.5, Task 8) ------------------------------------------------------------

/** Every dovetail reader's output for a part, as one string (exact: JSON writes a double's shortest round-trip form). */
function readerDigest(b: Board): string {
  const ds = b.dovetails ?? [];
  const out = {
    curves: geometryBoard(b).curves,
    corners: builtDovetails(b).map((d) => dovetailCorners(b, d)),
    faults: ds.map((d) => dovetailFaults(b, d)),
    zones: dovetailZones(b),
    contacts: contactRegions(b),
    lines: ds.flatMap((d) => [dovetailLine(b, d, IMPERIAL), dovetailLine(b, d, METRIC)]),
    benches: [dovetailBenches(b, IMPERIAL), dovetailBenches(b, METRIC)],
    snaps: boardSnapPoints(b),
    edges: boardEdges(b),
    bodies: boardBodies(b),
  };
  return createHash('sha256').update(JSON.stringify(out)).digest('hex');
}

describe('lips on the edges: every through, half-blind and end-lipped output is byte for byte as before (the span is + 0)', () => {
  const cases: [string, Board[]][] = [
    ['through drawer', D.parts],
    ['through drawer, swapped', dovetailedDrawer(H, N, S, P, true).parts],
    ['half-blind drawer', HB.parts],
    ['half-blind drawer, swapped', halfBlindDrawer(152 / 25.4, 4, 7, 6 / 25.4, 6 / 25.4, true).parts],
    ['lipped drawer', LD.parts],
    ['lipped drawer, swapped', lippedDrawer(152 / 25.4, 4, 7, 6 / 25.4, 6 / 25.4, 6 / 25.4, true).parts],
    ['lipped carcase', [lippedCarcase(6, 4, 8, 0.25, 3 / 16, 5 / 16).tails, lippedCarcase(6, 4, 8, 0.25, 3 / 16, 5 / 16).pins]],
    ['lipped width corner', [lippedWidthCorner(4, 3, 6, 0.25, 0.25, 0.25, true).tails, lippedWidthCorner(4, 3, 6, 0.25, 0.25, 0.25, true).pins]],
  ];
  // Captured at f6c2752c, before the J span existed; re-captured for fu 870 (dovetails spec, Amended 2026-11-29: the corners and
  // snap points widened), after checking every other reader's digest, the corners and snaps left out, unchanged against 3b2f063e.
  // Re-captured for fu 515 (2026-12-09: each bench gains its `stations` line), after checking every digest with `stations`
  // left out unchanged against these.
  const digests: Record<string, string[]> = {
    'through drawer': [
      'b1406d0eac3ea0e7a766dd3dea1ca0440625138c74e45558a16492249168330a',
      '1f9a63a6fedbeba23cfe440af83fdf37ee8b6154929809058511dfd50a65e0b2',
      '2b75510cdee247a5e5340de200d884de7b76ef2bbd88b3cb969e3f9f915607e8',
      'ae6f273d4e8aad5ad0c111ae0fa55307fcd3b70125343600e082ab468a65fc48',
    ],
    'through drawer, swapped': [
      '4fb6c79475660f756c799e970ce74b5889217865be5485f868aef7e67a930a56',
      'cdaccadb0b2ffa1d8c25619159f354fe0fc156d4f0eb07a717a0215278ad6b63',
      'f410fdea9703b651ac5200f64b3ba49dd676c14fd2439039bcb4ec0bfb3a39ae',
      '36864918bfa926c5615c04991430ec59c8a6caa8272d9994497e7ca1ff40283e',
    ],
    'half-blind drawer': [
      'a2ade60290136de45e5e5641fd369b0be734a7c951055ca514773b224b789142',
      '2f88f73e771aefaacc62ea01baad40c1e2d10818800050361f2ad47060d8a34c',
      '9f8aa63c664f6c4d4d9d07d0a10427ec1df60fe56e44246d61b24eefff1f5d92',
      '8e91e5e5416f52ecf3cd67c5ed61b301e351d718f1ffa07baa16ead1c73caff4',
    ],
    'half-blind drawer, swapped': [
      '43e1b766b260a5e6c8b923ae24522d436612d77d22551e9218f17838704cb2e2',
      'f6e91c6f9e8a8a5ec9d3143e770c31d6b528732ebd3fdf42de522eadf86fdd4b',
      '2c8f3e3d0a285af49c7b186f324eb4bddb816372a98b5c02301c57b245058a19',
      '2bef40eac39cd49a0ac7600913bf0ee497f00fc143d54a7d9c68b19ab74ca72d',
    ],
    'lipped drawer': [
      'e4d076def0163643143830ec25a26ab8516e26704baf77140309b01ed25ecd8e',
      'ab4f553e160da29407ada0d050d02dbac1698dce0bf9a5a4366f0275b85b5ec0',
      '0742d546da78f03ba4a8231e319bd6924a1d384b7587b3a8d5d7f452a4a62c60',
      '48e27893ad7c73b4acff223af79c97cad4adb4c20c39d83013b28cb9537853dd',
    ],
    'lipped drawer, swapped': [
      '01aceee34f22dc8df77cdc678e88c5f86ec6f38e172346c4cfcd2a814b211379',
      '8ea046cd38342c3e53ed38b4fe01c0fdffed80dc25a48e7126fcdc692854ea64',
      'd036b4992712c55c33addab5c3fee47b36bebe89b17e551abba219eccf0a8585',
      'da63cd1cd8410fc1e7e8e48dade30cb9cce20556eee3a98d8c83dac637aee120',
    ],
    'lipped carcase': [
      'ecad3ec1c7d39b79806c549545d5ccff087915e99af931d03d0ca3aac7d56a1a',
      'e6df43a2415fb25beee2236ec787b97d1e6ff4d90e2ddb1f7cf609b576083e5d',
    ],
    'lipped width corner': [
      'bb0b68373e301439506a9c53e9dfbdf3f8cf9130ffb130eb67a92eb528b57cb1',
      '57d25926c64012b54c568fe75c9805831fd3c44b74557006fe19b0be158c864f',
    ],
  };
  for (const [name, parts] of cases) {
    it(name, () => {
      const got = parts.map(readerDigest);
      expect(got).toEqual(digests[name]);
    });
  }
});

const EDGES: Edges[] = ['min', 'max', 'both'];
const jLipsOf = (c: LippedCorner) => c.jRabbets.length;
/** `expectLipped`, and each J rabbet empty of both parts, each J lip the pins part's wood whole. */
const expectJLipped = (c: LippedCorner, edges: Edges) => {
  expect(jLipsOf(c)).toBe(edges === 'both' ? 2 : 1);
  expectLipped(c);
  for (const box of c.jRabbets) {
    const R = boxVolume(box);
    expect(R).toBeGreaterThan(0);
    expect(woodIn(c.pins, box) / R).toBeLessThanOrEqual(1e-9);
    expect(woodIn(c.tails, box) / R).toBeLessThanOrEqual(1e-9);
  }
  for (const box of c.jLips) {
    const V = boxVolume(box);
    expect(Math.abs(woodIn(c.pins, box) - V) / V).toBeLessThanOrEqual(1e-9);
  }
};

describe('lips on the edges: the partition, both rabbets empty, both lips whole (spec §3.5)', () => {
  for (const edges of EDGES) {
    for (const [H_, N_, s] of LIPPED_LAYOUTS) {
      for (const [lap, lip] of LIPS) {
        for (const swap of [false, true]) {
          const tag = `${edges}: H ${H_.toFixed(4)}, ${N_} tails, 1:${s}, lap ${lap.toFixed(4)}, lip ${lip.toFixed(4)}${swap ? ', swapped' : ''}`;
          it(`a drawer's four corners, ${tag}`, () => {
            for (const c of lippedDrawer(H_, N_, s, P, lap, lip, swap, 0.75, 0.5, edges).corners) expectJLipped(c, edges);
          });
          it(`a carcase corner, ${tag}`, () => expectJLipped(lippedCarcase(H_, N_, s, P, lap, lip, swap, edges), edges));
          it(`a width-run corner, ${tag}`, () => expectJLipped(lippedWidthCorner(H_, N_, s, P, lap, lip, swap, edges), edges));
        }
      }
    }
  }
  it('the fixtures put a lipped part-local J face at the world min on some parts and at the world max on others', () => {
    const sides = new Set<string>();
    for (const edges of ['min', 'max'] as const) {
      const cs = [...lippedDrawer(6, 4, 8, P, 0.25, 0.25, false, 0.75, 0.5, edges).corners, ...lippedDrawer(6, 4, 8, P, 0.25, 0.25, true, 0.75, 0.5, edges).corners,
        lippedCarcase(6, 4, 8, P, 0.25, 0.25, false, edges), lippedCarcase(6, 4, 8, P, 0.25, 0.25, true, edges),
        lippedWidthCorner(6, 4, 8, P, 0.25, 0.25, false, edges), lippedWidthCorner(6, 4, 8, P, 0.25, 0.25, true, edges)];
      for (const c of cs) {
        const J = jointLineOf(c.pins.dovetails![0]!.dim);
        sides.add(`${edges}:${axisFrame(c.pins).find((a) => a.dim === J)!.reversed ? 'reversed' : 'forward'}`);
      }
    }
    expect(sides).toEqual(new Set(['min:reversed', 'min:forward', 'max:reversed', 'max:forward']));
  });
});

/** Three J-lipped fronts (one per `edges`), and their twins on other fixtures, for the rest. */
const JLD = Object.fromEntries(EDGES.map((e) => [e, lippedDrawer(H, N, S, P, LAP, LIP, false, 0.75, 0.5, e)])) as Record<Edges, ReturnType<typeof lippedDrawer>>;
const jFront = (e: Edges) => JLD[e].parts[0]!;
const jExtra = (e: Edges) => [
  lippedCarcase(6, 4, 8, 0.25, 3 / 16, 5 / 16, false, e).pins, lippedWidthCorner(6, 4, 8, 0.25, 6 / 25.4, 6 / 25.4, true, e).pins,
  lippedDrawer(152 / 25.4, 4, 7, 0.25, 6 / 25.4, 6 / 25.4, true, 0.75, 0.5, e).parts[3]!,
];

describe('lips on the edges: view curves (hand-derived)', () => {
  for (const e of EDGES) {
    it(`${e}: the sockets offset by the min lip, one J rabbet per lipped face from the first lipped pins entry only`, () => {
      const f = jFront(e);
      const [dMin, dMax] = f.dovetails!;
      expect([dMin!.lipEdges, dMax!.lipEdges]).toEqual([e, e]);
      const T = f.thickness;
      const vi = dMin!.outside === 'max' ? 0 : T;
      const vl = dMin!.outside === 'max' ? T - LAP : LAP;
      const lo = e === 'max' ? 0 : LIP;
      expect(f.width).toBe(H + (e === 'both' ? 2 * LIP : LIP));
      const curves = geometryBoard(f).curves;
      // The sockets: the half-blind outline at the lap plane on the layout over H, every bound + lo.
      const { bounds } = dovetailLayout(H, N, S, P);
      for (const d of [dMin!, dMax!]) {
        const sockets = curves.filter((c) => c.id.startsWith(`dovetail/${d.id}/`) && /\/\d+$/.test(c.id));
        expect(sockets).toHaveLength(N);
        for (const [k, c] of sockets.entries()) {
          expect(c.start).toEqual([bounds[2 * k + 1]! + lo, vl]);
          expect(c.segments[0]!.to).toEqual([bounds[2 * k + 2]! + lo, vl]);
        }
      }
      const jr = curves.filter((c) => /\/rabbet-(min|max)$/.test(c.id));
      expect(jr.map((c) => c.id).sort()).toEqual((e === 'both' ? ['min', 'max'] : [e]).map((x) => `dovetail/${dMin!.id}/rabbet-${x}`).sort());
      for (const c of jr) {
        expect(c.through).toBe('length');
        expect(spanOf(c)).toEqual({ lo: 0, hi: f.length, stopLo: false, stopHi: false, square: true });
        const pts = [c.start, ...c.segments.map((g) => g.to)];
        const strip = c.id.endsWith('min') ? [0, LIP] : [f.width - LIP, f.width];
        expect(new Set(pts.map((q) => q[0]))).toEqual(new Set(strip));
        expect(new Set(pts.map((q) => q[1]))).toEqual(new Set([vi, vl]));
      }
      // The end rabbets still run all of the part's J.
      for (const d of [dMin!, dMax!]) expect(spanOf(curves.find((c) => c.id === `dovetail/${d.id}/rabbet`)!)).toEqual({ lo: 0, hi: f.width, stopLo: false, stopHi: false, square: true });
    });
  }
  it('geometryKey and boardUVSignature tell a J-lipped part from its ends-only twin (inv 15)', () => {
    const f = jFront('min');
    const twin = withDovetails(f, f.dovetails!.map(({ lipEdges: _e, ...x }) => x));
    expect(geometryKey(f)).not.toBe(geometryKey(twin));
    expect(boardUVSignature(f)).not.toBe(boardUVSignature(twin));
  });
});

describe('lips on the edges: bodies convex, the mesh watertight where the rabbets overlap', () => {
  for (const e of EDGES) {
    it(`${e}: every body convex`, () => {
      for (const b of [jFront(e), JLD[e].parts[1]!, ...jExtra(e)]) {
        expect(builtDovetails(b).some((d) => d.lipEdges === e)).toBe(true);
        for (const body of boardBodies(b)) {
          const verts = body.faces.flatMap((f) => f.verts);
          for (const f of body.faces) {
            const v0 = f.verts[0]!;
            for (const v of verts) expect((v[0]! - v0[0]!) * f.n[0] + (v[1]! - v0[1]!) * f.n[1] + (v[2]! - v0[2]!) * f.n[2]).toBeLessThanOrEqual(1e-9);
          }
        }
      }
    });
    it(`${e}: watertight (curvesWatertight's check), the pins parts and their tails partners`, () => {
      for (const b of [...JLD[e].parts, ...jExtra(e)]) {
        const r = unmatchedEdges(b);
        expect(r.triangles).toBeGreaterThan(0);
        expect(r.unmatched).toBe(0);
      }
    });
  }
});

/** A point is ON WOOD when `stockProbe` (closed) takes it AND some octant 1e-6 off it, inside the part's box, is stock — the
 *  closed probe alone takes a removed box's air corner (it lies on the waste outline's boundary). */
function onWood(b: Board): (q: Record<Dimension, number>) => boolean {
  const probe = stockProbe(geometryBoard(b));
  const h = 1e-6;
  return (q) => {
    if (!probe(q as never)) return false;
    for (const sl of [-h, h]) for (const sw of [-h, h]) for (const st of [-h, h]) {
      const o = { length: q.length + sl, width: q.width + sw, thickness: q.thickness + st };
      if (DIMS3.some((k) => o[k] < 0 || o[k] > b[k])) continue;
      if (probe(o as never)) return true;
    }
    return false;
  };
}

describe('lips on the edges: snap points and edges (inv 16: drawn wood edges only)', () => {
  it('the octant probe is not vacuous: it refuses the end rabbet\'s air corner that the closed probe takes', () => {
    const d = ldFront.dovetails!.find((x) => x.end === 'min')!;
    const vi = d.outside === 'max' ? 0 : ldFront.thickness;
    const air = { length: 0, width: 0, thickness: vi };
    expect(onWood(ldFront)(air)).toBe(false);
    expect(onWood(ldFront)({ length: 0, width: 0, thickness: d.outside === 'max' ? ldFront.thickness - LAP : LAP })).toBe(true);
  });
  for (const e of EDGES) {
    const f = jFront(e);
    const d = f.dovetails!.find((x) => x.end === 'min')!;
    const T = f.thickness, Lf = f.length, W = f.width;
    const vi = d.outside === 'max' ? 0 : T;
    const vl = d.outside === 'max' ? T - LAP : LAP;
    const lo = e === 'max' ? 0 : LIP;
    const strips: [number, number, number][] = [...(e !== 'max' ? [[0, 0, LIP] as [number, number, number]] : []), ...(e !== 'min' ? [[W, W - LIP, W] as [number, number, number]] : [])];
    it(`${e}: dovetailCorners as hand-derived — the sockets on the span, the end rabbets' corners moved to the J rabbets' cheeks`, () => {
      const { bounds } = dovetailLayout(H, N, S, P);
      const pt = (length: number, width: number, thickness: number) => ({ length, width, thickness });
      const cheek = (face: number) => (face === 0 ? (e === 'max' ? 0 : LIP) : (e === 'min' ? W : W - LIP));
      // fu 870 (dovetails spec, Amended 2026-11-29, DC-2): each socket's narrow corners on the inside face too.
      const w = (T - LAP) / S;
      const expected = [
        ...bounds.slice(1, -1).flatMap((j) => [pt(LIP, j + lo, vl), pt(LIP + d.depth, j + lo, vl)]),
        ...Array.from({ length: N }, (_, k) => [bounds[2 * k + 1]! + lo + w, bounds[2 * k + 2]! + lo - w])
          .flat().flatMap((j) => [pt(LIP, j, vi), pt(LIP + d.depth, j, vi)]),
        ...[0, W].flatMap((face) => [pt(0, face, vl), pt(LIP, cheek(face), vi), pt(LIP, cheek(face), vl)]),
      ];
      const key = (c: Record<Dimension, number>) => DIMS3.map((k) => c[k].toFixed(9)).join(',');
      expect(dovetailCorners(f, d).map(key).sort()).toEqual(expected.map(key).sort());
      // Both ends carry an end rabbet: the J rabbets add no run-end corners.
      const other = f.dovetails!.find((x) => x.end === 'max')!;
      expect(dovetailCorners(f, other)).toHaveLength(4 * 2 * N + 6);
    });
    it(`${e}: every dovetail corner and every snap point is on wood, none in any rabbet's air`, () => {
      const wood = onWood(f);
      for (const x of builtDovetails(f)) for (const c of dovetailCorners(f, x)) expect(wood(c), JSON.stringify(c)).toBe(true);
      const pts = boardSnapPoints(f).map((q) => local(f, q.at));
      for (const q of pts) expect(wood(q), JSON.stringify(q)).toBe(true);
      for (const x of builtDovetails(f)) for (const c of dovetailCorners(f, x)) expect(pts.some((q) => DIMS3.every((k) => near(q[k], c[k])))).toBe(true);
    });
    it(`${e}: a J rabbet running out at a plain end offers its three drawn corners there, never its air corner`, () => {
      // The max end's entry removed: the J rabbets run out at the max end face.
      const one = withDovetails(f, [d]);
      const corners = dovetailCorners(one, d);
      const atEnd = corners.filter((c) => near(c.length, Lf));
      const expected = strips.flatMap(([face, a, c]) => {
        const ch = face === 0 ? c : a;
        return [{ length: Lf, width: face, thickness: vl }, { length: Lf, width: ch, thickness: vi }, { length: Lf, width: ch, thickness: vl }];
      });
      const key = (c: Record<Dimension, number>) => DIMS3.map((k) => c[k].toFixed(9)).join(',');
      expect(atEnd.map(key).sort()).toEqual(expected.map(key).sort());
      const wood = onWood(one);
      for (const c of corners) expect(wood(c), JSON.stringify(c)).toBe(true);
    });
    it(`${e}: the shoulder lines run between the sockets (lap plane) and the mouths (inside face), over the span only`, () => {
      const segs = boardEdges(f);
      const { bounds } = dovetailLayout(H, N, S, P);
      const w = (T - LAP) / S;
      const sockets: [number, number][] = Array.from({ length: N }, (_, k) => [bounds[2 * k + 1]! + lo, bounds[2 * k + 2]! + lo]);
      const mouths = sockets.map(([a, c]) => [a + w, c - w] as [number, number]);
      const spanHi = lo + H;
      const across = (run: number, t: number) => segs.filter(([a, b]) => near(a.length, run) && near(b.length, run) && near(a.thickness, t) && near(b.thickness, t));
      const covered = (ss: typeof segs) => ss.reduce((sum, [a, b]) => sum + Math.abs(b.width - a.width), 0);
      const meets = ([a, b]: (typeof segs)[number], spans: [number, number][]) =>
        spans.some(([p, q]) => Math.min(Math.max(a.width, b.width), q) - Math.max(Math.min(a.width, b.width), p) > 1e-9);
      for (const run of [LIP, Lf - LIP]) {
        for (const [t, gaps] of [[vl, sockets], [vi, mouths]] as const) {
          const ss = across(run, t);
          expect(ss.length).toBeGreaterThan(0);
          for (const [a, b] of ss) expect(Math.min(a.width, b.width) >= lo - 1e-9 && Math.max(a.width, b.width) <= spanHi + 1e-9).toBe(true);
          expect(ss.filter((x) => meets(x, gaps))).toEqual([]);
          expect(covered(ss)).toBeCloseTo(H - gaps.reduce((sum, [a, c]) => sum + (c - a), 0), 9);
        }
      }
    });
    it(`${e}: edges run along each J rabbet's drawn edges, none in any rabbet's air, no facet line across the overlap`, () => {
      const segs = boardEdges(f);
      const along = (j: number, t: number) => segs.filter(([a, b]) => near(a.width, j) && near(b.width, j) && near(a.thickness, t) && near(b.thickness, t));
      const covered = (ss: typeof segs) => ss.reduce((sum, [a, b]) => sum + Math.abs(b.length - a.length), 0);
      for (const [face, a, c] of strips) {
        const ch = face === 0 ? c : a;
        // The lip's corner on the lap plane: the whole run.
        expect(covered(along(face, vl))).toBeCloseTo(Lf, 9);
        // The air corner line (J face × inside face): nothing.
        expect(along(face, vi)).toEqual([]);
        // The cheek's two lines: between the shoulders only.
        for (const t of [vl, vi]) {
          const ss = along(ch, t);
          expect(covered(ss)).toBeCloseTo(Lf - 2 * LIP, 9);
          for (const [p, q] of ss) expect(Math.min(p.length, q.length) >= LIP - 1e-9 && Math.max(p.length, q.length) <= Lf - LIP + 1e-9).toBe(true);
        }
      }
      const tlo = Math.min(vi, vl), thi = Math.max(vi, vl);
      const inside = (x: number, a: number, b: number) => x > a + 1e-9 && x < b - 1e-9;
      for (const [p, q] of segs) {
        const m = { length: (p.length + q.length) / 2, width: (p.width + q.width) / 2, thickness: (p.thickness + q.thickness) / 2 };
        const behindLap = inside(m.thickness, tlo, thi);
        const inEnd = inside(m.length, 0, LIP) || inside(m.length, Lf - LIP, Lf);
        const inStrip = strips.some(([, a, c]) => inside(m.width, a, c));
        expect(behindLap && (inEnd || inStrip), JSON.stringify(m)).toBe(false);
        // On the floor (the lap plane) in an L × L overlap square: only its two outer lines (the end face's, the J face's).
        if (near(p.thickness, vl) && near(q.thickness, vl)) {
          for (const [face, a, c] of strips) {
            for (const [r0, r1, endFace] of [[0, LIP, 0], [Lf - LIP, Lf, Lf]] as const) {
              const inSquare = m.length > r0 - 1e-9 && m.length < r1 + 1e-9 && m.width > a - 1e-9 && m.width < c + 1e-9;
              if (!inSquare) continue;
              const outer = (near(p.length, endFace) && near(q.length, endFace)) || (near(p.width, face) && near(q.width, face));
              expect(outer, JSON.stringify([p, q])).toBe(true);
            }
          }
        }
      }
    });
  }
});

describe('lips on the edges: a mirror along J (inv 44, flag flips)', () => {
  it('max becomes min, and the reflected part\'s wood is the mirror image of the original\'s', () => {
    const f = jFront('max');
    const m = withDovetails(f, mirrorDovetails(f.dovetails!, 'width'));
    expect(m.dovetails!.map((d) => d.lipEdges)).toEqual(['min', 'min']);
    const W = f.width;
    const reflect = (q: Record<Dimension, number>) => ({ ...q, width: W - q.width });
    // The same wood: total volume, and the probe at points off every feature plane (irrational offsets).
    const volOf = (b: Board) => boardBodies(b).reduce((s, body) => s + bodyVolume(body), 0);
    expect(Math.abs(volOf(m) - volOf(f))).toBeLessThanOrEqual(1e-9 * volOf(f));
    const pf = stockProbe(geometryBoard(f)), pm = stockProbe(geometryBoard(m));
    let air = 0;
    for (let i = 0; i < 40; i += 1) for (let j = 0; j < 23; j += 1) for (let k = 0; k < 7; k += 1) {
      const q = { length: (i + Math.SQRT1_2 / 3) * (f.length / 40), width: (j + Math.SQRT1_2 / 5) * (W / 23), thickness: (k + Math.SQRT1_2 / 7) * (f.thickness / 7) };
      const a = pf(reflect(q) as never);
      expect(pm(q as never)).toBe(a);
      if (!a) air += 1;
    }
    expect(air).toBeGreaterThan(0);
    // And the drawn edges, reflected.
    const fix = (x: number) => (Math.abs(x) < 5e-8 ? 0 : x).toFixed(7);
    const key = ([a, b]: [Record<Dimension, number>, Record<Dimension, number>]) =>
      [a, b].map((v) => DIMS3.map((k) => fix(v[k])).join(',')).sort().join('|');
    expect(boardEdges(m).map(key).sort()).toEqual(boardEdges(f).map(([a, b]) => key([reflect(a), reflect(b)])).sort());
  });
});

describe('lips on the edges: the J-rabbet source is matched by (dim, end), not object identity', () => {
  it('a COPIED entry still yields the J rabbets and their run-end corners', () => {
    for (const e of EDGES) {
      const f = jFront(e);
      const d = f.dovetails!.find((x) => x.end === 'min')!;
      const copy = { ...d };
      const ids = dovetailViewCurves(f, copy).map((c) => c.id).filter((id) => /\/rabbet-(min|max)$/.test(id));
      expect(ids.sort(), e).toEqual((e === 'both' ? ['min', 'max'] : [e]).map((x) => `dovetail/${d.id}/rabbet-${x}`).sort());
      // With the max end removed, the copy offers the J rabbets' corners at the plain end.
      const one = withDovetails(f, [d]);
      expect(dovetailCorners(one, { ...d }).filter((c) => near(c.length, one.length)).length, e).toBe(3 * (e === 'both' ? 2 : 1));
    }
  });
});

describe('lips on the edges: the Plans callout tags the J rabbets\' edges as the dovetail (joint callouts spec §5, lipped spec §3.4)', () => {
  /** FRONT view: the front's segments wholly inside a J strip's world y range, outside both end zones on x. */
  const stripSegs = (parts: Board[], f: Board, L: number, run: number) => {
    const segs = [...drawView(parts, FRONT).visible, ...drawView(parts, FRONT).hidden].filter((s) => s.part === f.id);
    const ys = [0, f.width].map((w) => toWorld(f, { length: 0, width: w, thickness: 0 })[1]!);
    const xs = [run, f.length - run].map((u) => toWorld(f, { length: u, width: 0, thickness: 0 })[0]!).sort((a, b) => a - b);
    const lo = Math.min(...ys), hi = Math.max(...ys);
    const strips = [[lo, lo + L], [hi - L, hi]];
    // Reaching between the end zones on x (a long edge's ends may both lie past them).
    const reaches = (s: { a: readonly number[]; b: readonly number[] }) => Math.max(s.a[0]!, s.b[0]!) > xs[0]! + 1e-9 && Math.min(s.a[0]!, s.b[0]!) < xs[1]! - 1e-9;
    return strips.map(([a, c]) => segs.filter((s) => [s.a, s.b].every((p) => p[1]! >= a! - 1e-9 && p[1]! <= c! + 1e-9) && reaches(s)));
  };
  it('every segment on a lipped J strip, between the end zones, carries the J-rabbet source entry\'s tag', () => {
    for (const e of EDGES) {
      const parts = JLD[e].parts;
      const f = parts[0]!;
      const src = builtDovetails(f).find((d) => d.lipEdges !== undefined)!;
      const d = f.dovetails![0]!;
      const run = d.depth + LIP;
      // The strip at J min is world-low (on edge, J = width = world Y up).
      const [low, high] = stripSegs(parts, f, LIP, run);
      for (const [lipped, segs] of [[e !== 'max', low!], [e !== 'min', high!]] as const) {
        if (!lipped) continue;
        expect(segs.length, e).toBeGreaterThan(0);
        for (const s of segs) expect(s.feature, `${e} ${s.a} → ${s.b}`).toBe(`${f.id}:dovetail:${src.id}`);
      }
    }
  });
  it('an ends-only lipped front tags nothing there (the strips are new)', () => {
    const [low] = stripSegs(LD.parts, ldFront, LIP, ldFront.dovetails![0]!.depth + LIP);
    expect(low!.length).toBeGreaterThan(0);
    for (const s of low!) expect(s.feature).toBeUndefined();
  });
});

describe('lips on the edges: an alien dovetail beside a J-lipped entry lays out over its whole J (fix round 2, inv 62)', () => {
  const f = jFront('both');
  const lipped = f.dovetails!.find((d) => d.end === 'min')!;
  const aliens: [string, Dovetail][] = [
    ['tails', { id: 'x', dim: 'length', end: 'max', role: 'tails', count: 4, slope: 8, pin: P, depth: 0.5 }],
    ['through pins', { id: 'x', dim: 'length', end: 'max', role: 'pins', count: 4, slope: 8, pin: P, depth: 0.5, outside: 'min' }],
    ['half-blind pins', { id: 'x', dim: 'length', end: 'max', role: 'pins', count: 4, slope: 8, pin: P, depth: 0.5, outside: 'min', lap: 0.25 }],
    // On the other dim, a half-blind pins entry (a J-lipped one there would carry its own J lips when alone: not comparable).
    ['other-dim pins', { id: 'x', dim: 'width', end: 'max', role: 'pins', count: 3, slope: 8, pin: P, depth: 0.5, outside: 'min', lap: 0.25 }],
    ['other-dim tails', { id: 'x', dim: 'width', end: 'min', role: 'tails', count: 3, slope: 8, pin: P, depth: 0.5 }],
  ];
  for (const [name, x] of aliens) {
    it(`${name}: its view curves and corners equal the same entry's on the part without the J-lipped partner`, () => {
      const withPartner = withDovetails(f, [lipped, x]);
      const alone = withDovetails(f, [x]);
      expect(dovetailFaults(withPartner, withPartner.dovetails!.find((d) => d.id === lipped.id)!)).toContain('lip');
      const xa = withPartner.dovetails!.find((d) => d.id === 'x')!;
      const xb = alone.dovetails!.find((d) => d.id === 'x')!;
      expect(dovetailViewCurves(withPartner, xa)).toEqual(dovetailViewCurves(alone, xb));
      expect(dovetailCorners(withPartner, xa)).toEqual(dovetailCorners(alone, xb));
    });
  }
});

// ---- Uneven corners (uneven corners spec §3.3, §3.4; Task 1, the proof) --------------------------------------------

type UKind = 'through' | 'half-blind' | 'lipped';
/** The lap and the lip of every half-blind and lipped case (lipped: Ends only). */
const UL = 0.25;
/** One EVEN corner of two fresh plain parts, by hand: a drawer's front-left corner (both on edge, J world Y) or a carcase
 *  corner (the tail part a flat top turned 90° about its run axis from the drawer's, J world Z, reversed on the side). */
function evenCorner(kind: UKind, geom: 'drawer' | 'carcase', H_: number, N_: number, s: number): LippedCorner | HalfBlindCorner | { tails: Board; pins: Board; box: WorldBox } {
  let tail: Board, pin: Board;
  if (geom === 'drawer') {
    const { f, l } = drawer(H_, 0.75, 0.5);
    tail = l; pin = f;
  } else {
    const tTop = 0.75, tSide = 0.625, hSide = 20;
    tail = createBoard({ id: 'top', name: 'Top', posture: 'flat', rotation: 0, length: 18, width: H_, thickness: tTop, position: [0, hSide - tTop, 0] });
    pin = createBoard({ id: 'side', name: 'Side', posture: 'upright', rotation: 90, length: hSide, width: H_, thickness: tSide, position: [0, 0, 0] });
  }
  if (kind === 'through') return throughCorner(tail, 'length', pin, 'length', N_, s, P);
  if (kind === 'half-blind') return halfBlindCorner(tail, 'length', pin, 'length', N_, s, P, UL);
  return lippedCorner(tail, 'length', pin, 'length', N_, s, P, UL, UL);
}
/** The world J axis of a corner's part (its entry's joint line through the turn table). */
const jAxis = (b: Board) => axisFrame(b).findIndex((a) => a.dim === jointLineOf(b.dovetails![0]!.dim));
/** `box` widened on world axis `k` by `below` and `above` (read off the INPUTS: the lipped fixture's rabbet and lip span Hi's old J). */
const widen = (box: WorldBox, k: number, below: number, above: number): WorldBox => {
  const out: WorldBox = { min: [...box.min] as Vec, max: [...box.max] as Vec };
  out.min[k] -= below; out.max[k] += above;
  return out;
};

const U_LAYOUTS: [number, number, number][] = [[6, 4, 8], [4, 3, 6], [152 / 25.4, 4, 7]];
const MARGINS: [number, number][] = [[0, 1], [0.5, 0], [0.75, 5 / 8]];
const U_CASES: [UKind, 'tails' | 'pins'][] = [['through', 'pins'], ['half-blind', 'pins'], ['lipped', 'pins'], ['through', 'tails']];
const GEOMS = ['drawer', 'carcase'] as const;

interface UCase { tag: string; kind: UKind; hi: 'tails' | 'pins'; even: ReturnType<typeof evenCorner>; c: ReturnType<typeof evenCorner> & { plain: WorldBox[] }; below: number; above: number }
function uCases(layouts = U_LAYOUTS): UCase[] {
  const out: UCase[] = [];
  for (const [kind, hi] of U_CASES) for (const geom of GEOMS) for (const [H_, N_, s] of layouts) for (const [below, above] of MARGINS) {
    const even = evenCorner(kind, geom, H_, N_, s);
    out.push({ tag: `${kind}, Hi = ${hi}, ${geom}, H ${H_.toFixed(4)}, ${N_} tails, 1:${s}, below ${below}, above ${above}`, kind, hi, even, c: unevenCorner(even, hi, below, above), below, above });
  }
  return out;
}
const hiOf = (u: UCase) => u.c[u.hi];
const evenHiOf = (u: UCase) => u.even[u.hi];

describe('uneven: the partition over the SHARED span, the plain wood Hi\'s alone (spec §3.4, §8)', () => {
  for (const u of uCases()) {
    it(u.tag, () => {
      const { c } = u;
      // The margins were written (Hi's entry only; Lo unchanged).
      const d = hiOf(u).dovetails![0]!;
      expect((d.plainMin ?? 0) + (d.plainMax ?? 0)).toBe(u.below + u.above);
      expect(c[u.hi === 'tails' ? 'pins' : 'tails']).toBe(u.even[u.hi === 'tails' ? 'pins' : 'tails']);
      expectCornerPartition(c.tails, c.pins, c.box);
      expect(c.plain).toHaveLength((u.below > 0 ? 1 : 0) + (u.above > 0 ? 1 : 0));
      const lo = c[u.hi === 'tails' ? 'pins' : 'tails'];
      for (const box of c.plain) {
        const V = boxVolume(box);
        expect(V).toBeGreaterThan(0);
        expect(Math.abs(woodIn(hiOf(u), box) - V) / V).toBeLessThanOrEqual(1e-9);
        expect(woodIn(lo, box) / V).toBeLessThanOrEqual(1e-12);
      }
      if (u.kind !== 'through') expectLapSlab(c.tails, c.pins, (c as HalfBlindCorner).slab);
      if (u.kind === 'lipped') {
        // The end rabbet and the lip run Hi's WHOLE J, the plain wood included: the input's boxes widened by the margins.
        const lc = u.even as LippedCorner;
        const k = jAxis(evenHiOf(u));
        expectLipRabbet(c.tails, c.pins, widen(lc.rabbet, k, u.below, u.above), widen(lc.lipBox, k, u.below, u.above));
      }
    });
  }
  it('the cases cover both endFacing branches (Hi\'s J min at the world min and at the world max) and both margins alone', () => {
    const all = uCases([[6, 4, 8]]);
    expect(new Set(all.map((u) => endFacing(evenHiOf(u), jAxis(evenHiOf(u)), -1)))).toEqual(new Set(['min', 'max']));
    const ds = all.map((u) => hiOf(u).dovetails![0]!);
    expect(ds.some((d) => d.plainMin !== undefined && d.plainMax === undefined)).toBe(true);
    expect(ds.some((d) => d.plainMax !== undefined && d.plainMin === undefined)).toBe(true);
    expect(ds.some((d) => d.plainMax !== undefined && d.plainMin !== undefined)).toBe(true);
    // A 0 margin writes no key (Global Constraints: never 0, never undefined).
    for (const d of ds) for (const key of ['plainMin', 'plainMax'] as const) if (key in d) expect(d[key]).toBeGreaterThan(1e-9);
  });
});

/** The representative set for the costlier checks: every kind and Hi, both poses, (3/4, 5/8) and (0, 1). */
const U_SOME = uCases([[6, 4, 8]]).filter((u) => u.below !== 0.5);

describe('uneven: bodies convex, the mesh watertight (spec §8; curvesWatertight\'s check)', () => {
  for (const u of U_SOME) {
    it(u.tag, () => {
      const b = hiOf(u);
      const bodies = boardBodies(b);
      expect(bodies.length).toBeGreaterThan(1);
      for (const body of bodies) {
        const verts = body.faces.flatMap((f) => f.verts);
        for (const f of body.faces) {
          const v0 = f.verts[0]!;
          for (const v of verts) expect((v[0]! - v0[0]!) * f.n[0] + (v[1]! - v0[1]!) * f.n[1] + (v[2]! - v0[2]!) * f.n[2]).toBeLessThanOrEqual(1e-9);
        }
      }
      const r = unmatchedEdges(b);
      expect(r.triangles).toBeGreaterThan(0);
      expect(r.unmatched).toBe(0);
    });
  }
});

describe('uneven: section caps through the joint and the plain band, each axis, total the bodies\' cross-section', () => {
  const capArea = (cap: { pieces: V3[][] } | null) => (cap ? cap.pieces.reduce((s, poly) => s + polyArea(poly), 0) : 0);
  function bodiesSection(b: Board, k: number, at: number): number {
    const n: V3 = [0, 0, 0]; n[k] = 1;
    let area = 0;
    for (const f of worldFaces(b)) {
      for (const face of clipAll(f, [{ n, d: -at }])) if (face.verts.every((v) => Math.abs(v[k]! - at) <= 1e-9)) area += polyArea(face.verts);
    }
    return area;
  }
  const AXES: SectionAxis[] = ['side', 'top', 'front'];
  /** The cap's area at part-local `dim` = `localAt`, checked equal to the bodies' own cross-section there (1e-9). */
  function capAt(b: Board, dim: Dimension, localAt: number): number {
    const k = axisFrame(b).findIndex((a) => a.dim === dim);
    const probe = { length: b.length / 3, width: b.width / 3, thickness: b.thickness / 3, [dim]: localAt } as Record<Dimension, number>;
    const at = toWorld(b, probe)[k]!;
    const area = capArea(sectionCaps(b, { axis: AXES[k]!, at, flip: false }));
    const bodies = bodiesSection(b, k, at);
    expect(Math.abs(area - bodies)).toBeLessThanOrEqual(1e-9 * Math.max(1, bodies));
    return area;
  }
  for (const u of U_SOME) {
    it(u.tag, () => {
      const b = hiOf(u), e = evenHiOf(u);
      const d = b.dovetails![0]!;
      const J = jointLineOf(d.dim);
      const T = b.thickness;
      const lip = u.kind === 'lipped' && u.hi === 'pins' ? UL : 0;
      const pMin = d.plainMin ?? 0, pMax = d.plainMax ?? 0;
      const H_ = e[J];
      const tol = (x: number) => 1e-9 * Math.max(1, x);
      // Across the run, inside the joint (behind the shoulder on a lipped part): the even section plus the plain band, T thick.
      const x = lip + d.depth / 2;
      const run = d.end === 'max' ? b[d.dim] - x : x;
      expect(Math.abs(capAt(b, d.dim, run) - (capAt(e, d.dim, run) + T * (pMin + pMax)))).toBeLessThanOrEqual(tol(H_ * T));
      // Across the thickness, through the joint: the bodies' section (each depth through the plain band too).
      for (const t of [T / 5, T / 2, (4 * T) / 5]) capAt(b, 'thickness', t);
      // Across J in each plain band: uncut wood the whole run (less the end rabbet on a lipped part, L × (T − lap)).
      const plainArea = T * b[d.dim] - lip * (T - (d.lap ?? 0));
      if (pMin > 0) expect(Math.abs(capAt(b, J, pMin / 2) - plainArea)).toBeLessThanOrEqual(tol(plainArea));
      if (pMax > 0) expect(Math.abs(capAt(b, J, b[J] - pMax / 3) - plainArea)).toBeLessThanOrEqual(tol(plainArea));
      // Across J inside the shared span: the even part's section at the same station of the joint.
      for (const y of [H_ * 0.37, H_ * 0.81]) expect(Math.abs(capAt(b, J, pMin + y) - capAt(e, J, y))).toBeLessThanOrEqual(tol(T * b[d.dim]));
    });
  }
});

describe('uneven: edges and snap points (inv 16: nothing inside the plain wood; the sockets\' corners offset exactly)', () => {
  const strictlyIn = (box: WorldBox, w: readonly number[]) => [0, 1, 2].every((i) => w[i]! > box.min[i]! + 1e-9 && w[i]! < box.max[i]! - 1e-9);
  for (const u of uCases()) {
    it(u.tag, () => {
      const b = hiOf(u), e = evenHiOf(u);
      const d = b.dovetails![0]!;
      const J = jointLineOf(d.dim);
      const segs = boardEdges(b);
      const pts = boardSnapPoints(b);
      for (const box of u.c.plain) {
        for (const [p0, p1] of segs) {
          const mid = { length: (p0.length + p1.length) / 2, width: (p0.width + p1.width) / 2, thickness: (p0.thickness + p1.thickness) / 2 };
          for (const q of [p0, p1, mid]) expect(strictlyIn(box, toWorld(b, q))).toBe(false);
        }
        for (const q of pts) expect(strictlyIn(box, q.at)).toBe(false);
      }
      // A pins Hi draws NO line where its plain wood meets the joint (the half pin's wood runs on, unbroken), at either end of
      // the shared span; a tails Hi's half-pin socket wall there is a real face.
      const [j0, j1] = dovetailSpan(b, d);
      if (u.hi === 'pins') {
        for (const j of [j0, j1].filter((v) => v > 1e-9 && v < b[J] - 1e-9)) {
          expect(segs.filter(([p0, p1]) => near(p0[J], j) && near(p1[J], j))).toEqual([]);
        }
      }
      // The sockets' corners are the even corner's, offset on J by plainMin (the run and thickness untouched); a lipped
      // part's end-rabbet corners sit at its own J faces, 0 and b[J]. The first `4N` (the outside-plane corners: a tail's end
      // corners, a pin's wide ones) are `bound + pm`, EXACTLY. fu 870's floor and inside-face corners after them are
      // `(bound + pm) ∓ w`, against the reference `(bound ∓ w) + pm`: equivalent, but summed in another order, so to 1e-12.
      const de = e.dovetails![0]!;
      const ce = dovetailCorners(e, de), all = dovetailCorners(b, d);
      // fu 870 (DC-1): a tails Hi's half-pin socket wall meets its plain margin on the END face, a drawn wood corner (an edge
      // endpoint, `stockProbe` wood) that the even part's J face does not have: offered at each margin, at both faces.
      const end = d.end === 'max' ? b[d.dim] : 0;
      const margin = (q: Record<Dimension, number>) => u.hi === 'tails' && near(q[d.dim], end)
        && ((j0 > 1e-9 && near(q[J], j0)) || (j1 < b[J] - 1e-9 && near(q[J], j1)));
      const extra = all.filter(margin);
      expect(extra).toHaveLength(u.hi === 'tails' ? 2 * ((j0 > 1e-9 ? 1 : 0) + (j1 < b[J] - 1e-9 ? 1 : 0)) : 0);
      const ends = partGeometry(b).edges.flatMap(([p, q]) => [p, q]);
      const wood = stockProbe(b);
      for (const q of extra) {
        expect(ends.some((p) => DIMS3.every((k) => near(p[k], q[k])))).toBe(true);
        expect(wood(q)).toBe(true);
      }
      const cu = all.filter((q) => !margin(q));
      expect(cu).toHaveLength(ce.length);
      const sockets = u.kind === 'lipped' ? ce.length - 6 : ce.length;
      const pm = d.plainMin ?? 0;
      for (let i = 0; i < ce.length; i += 1) {
        expect(cu[i]![d.dim]).toBe(ce[i]![d.dim]);
        expect(cu[i]!.thickness).toBe(ce[i]!.thickness);
        if (i < 4 * de.count) expect(cu[i]![J]).toBe(ce[i]![J] + pm);
        else if (i < sockets) expect(Math.abs(cu[i]![J] - (ce[i]![J] + pm))).toBeLessThanOrEqual(1e-12);
        else expect(cu[i]![J]).toBe(ce[i]![J] === 0 ? 0 : b[J]);
      }
      // Every corner is a snap point (the margin corners included).
      for (const q of all) {
        const w = toWorld(b, q);
        expect(pts.some((p) => p.at.every((v, i) => Math.abs(v - w[i]!) <= 1e-9))).toBe(true);
      }
    });
  }
});
