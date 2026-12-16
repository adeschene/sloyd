import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { boardCenter, createBoard, defaultArch, holeInStock, partGeometry, stockChecks } from '../document/document';
import { geometryBoard, shapedPart } from '../document/profiles';
import { HOLE_SEGMENTS, type Hole } from '../document/holes';
import { fromWorld, toWorld } from '../document/snapPoints';
import type { Board, HoleRow } from '../document/types';
import type { V3 } from '../document/angleCuts';
import { bodyMesh, drawsAsBox, holeMesh, holesMesh, partMesh, plugFacesMesh, type PartMeshData } from './grainTiling';
import { faceGrainKinds } from './grainFaces';

// fu 1085 (plug-drawn spec §2): a PLUGGED counterbore's viewport solid. The rows are plugDrawn.test.ts's: a 30 x 12 x 3/4 side,
// 3/16 through, 3/8 x 3/8 counterbore from the top; EXIT adds a 3/8 x 1/8 far-side counterbore.
const T = 0.75;
const R = 3 / 16, r = 3 / 32, HEAD = 3 / 8, EXIT_DEPTH = 1 / 8;
const ROW: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 2, count: 2, pitch: 4, acrossFrom: 'min', inset: 1, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8 };
const EXIT: HoleRow = { ...ROW, exitHead: 'counterbore', exitHeadDiameter: 3 / 8, exitHeadDepth: 1 / 8 };
const SINK: HoleRow = { ...EXIT, head: 'countersink', headDepth: undefined, headAngle: 82 };
const side = (rows: HoleRow[]): Board => createBoard({ id: 's', name: 'Side', length: 30, width: 12, thickness: T, holes: rows });
const first = (rows: HoleRow[]) => { const b = side(rows); return { b, h: partGeometry(b).holes[0]! }; };

/** The area of a regular n-gon of circumradius ρ: what a disc fanned from HOLE_SEGMENTS ring vertices covers. */
const ngon = (rho: number) => (HOLE_SEGMENTS / 2) * rho * rho * Math.sin((2 * Math.PI) / HOLE_SEGMENTS);

interface Tri { local: V3[]; world: V3[]; normal: V3; area: number }
/** A mesh's triangles: each vertex board-local (fromWorld of its centred position + the board's centre), its first vertex's
 *  normal, and its area. */
function tris(b: Board, m: PartMeshData): Tri[] {
  const c = boardCenter(b);
  const out: Tri[] = [];
  const p = m.positions;
  for (let t = 0; t < p.length / 9; t += 1) {
    const world: V3[] = [0, 1, 2].map((k) => [p[9 * t + 3 * k]!, p[9 * t + 3 * k + 1]!, p[9 * t + 3 * k + 2]!] as V3);
    const local = world.map((w) => { const q = fromWorld(b, [w[0] + c[0], w[1] + c[1], w[2] + c[2]]); return [q.length, q.width, q.thickness] as V3; });
    const [a, bb, cc] = world as [V3, V3, V3];
    const e1 = [bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], e2 = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
    const x = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    out.push({ local, world, normal: [m.normals[9 * t]!, m.normals[9 * t + 1]!, m.normals[9 * t + 2]!], area: Math.hypot(x[0]!, x[1]!, x[2]!) / 2 });
  }
  return out;
}
/** A local point's radius about the hole's axis, and its axial depth from the mouth (into the wood positive). */
const radiusOf = (h: Hole, q: V3) => Math.hypot(q[0] - h.centre[0], q[1] - h.centre[1]);
const depthOf = (h: Hole, q: V3) => (q[2] - h.centre[2]) * h.dir;
/** A local direction in world terms (toWorld of two points' difference). */
function worldDir(b: Board, d: V3): V3 {
  const pt = (q: V3) => toWorld(b, { length: q[0], width: q[1], thickness: q[2] });
  const o = pt([1, 1, 0.1]); const e = pt([1 + d[0], 1 + d[1], 0.1 + d[2]]);
  return [e[0] - o[0], e[1] - o[1], e[2] - o[2]];
}
const near = (x: number, y: number, eps = 1e-5) => Math.abs(x - y) < eps;
const sameDir = (n: readonly number[], d: readonly number[]) => near(n[0]!, d[0]!) && near(n[1]!, d[1]!) && near(n[2]!, d[2]!);

describe('holeMesh: a plugged counterbore draws no wall and no step, and closes the bore (spec §2)', () => {
  it('the fixture is clean and its hole goes down from the top', () => {
    const { b, h } = first([{ ...EXIT, plug: true, exitPlug: true }]);
    expect(holeInStock(b, h)).toBe(true);
    expect(h.dir).toBe(-1);
    expect(h.centre[2]).toBe(T);
  });
  it('a plugged head: nothing at radius R in the head\'s depth; a cap at the step, radius ≤ r, facing into the bore', () => {
    const plain = first([ROW]);
    const atR = (x: ReturnType<typeof first>) => tris(x.b, holeMesh(x.b, x.h, partGeometry(x.b).bodies))
      .filter((t) => t.local.some((q) => near(radiusOf(x.h, q), R) && depthOf(x.h, q) < HEAD + 1e-6));
    expect(atR(plain).length).toBeGreaterThan(0);   // today's head wall and step
    const { b, h } = first([{ ...ROW, plug: true }]);
    const into = worldDir(b, [0, 0, h.dir]);
    const ts = tris(b, holeMesh(b, h, partGeometry(b).bodies));
    expect(ts.filter((t) => t.local.some((q) => near(radiusOf(h, q), R)))).toEqual([]);
    const cap = ts.filter((t) => t.local.every((q) => near(depthOf(h, q), HEAD)));
    expect(cap.length).toBeGreaterThan(0);
    for (const t of cap) {
      expect(sameDir(t.normal, into)).toBe(true);
      for (const q of t.local) expect(radiusOf(h, q)).toBeLessThanOrEqual(r + 1e-6);
    }
    expect(cap.reduce((s, t) => s + t.area, 0)).toBeCloseTo(ngon(r), 6);
    // The bore's wall is kept, mouth to far face.
    expect(ts.some((t) => t.local.some((q) => near(depthOf(h, q), T)) && t.local.every((q) => near(radiusOf(h, q), r)))).toBe(true);
  });
  it('a plugged exit: nothing at the exit\'s radius in its depth; a cap at its step facing back up the bore', () => {
    const { b, h } = first([{ ...EXIT, exitPlug: true }]);
    const back = worldDir(b, [0, 0, -h.dir]);
    const ts = tris(b, holeMesh(b, h, partGeometry(b).bodies));
    expect(ts.filter((t) => t.local.some((q) => near(radiusOf(h, q), R) && depthOf(h, q) > T - EXIT_DEPTH - 1e-6))).toEqual([]);
    const step = T - EXIT_DEPTH;
    const cap = ts.filter((t) => t.local.every((q) => near(depthOf(h, q), step)));
    expect(cap.length).toBeGreaterThan(0);
    for (const t of cap) {
      expect(sameDir(t.normal, back)).toBe(true);
      for (const q of t.local) expect(radiusOf(h, q)).toBeLessThanOrEqual(r + 1e-6);
    }
    expect(cap.reduce((s, t) => s + t.area, 0)).toBeCloseTo(ngon(r), 6);
    // The mouth's counterbore is drawn as today: its wall at R.
    expect(ts.some((t) => t.local.every((q) => near(radiusOf(h, q), R) && depthOf(h, q) < HEAD + 1e-6))).toBe(true);
  });
  it('both plugged: neither wall, nothing at radius R; two caps', () => {
    const { b, h } = first([{ ...EXIT, plug: true, exitPlug: true }]);
    const ts = tris(b, holeMesh(b, h, partGeometry(b).bodies));
    expect(ts.filter((t) => t.local.some((q) => near(radiusOf(h, q), R)))).toEqual([]);
    const area = (d: number) => ts.filter((t) => t.local.every((q) => near(depthOf(h, q), d))).reduce((s, t) => s + t.area, 0);
    expect(area(HEAD)).toBeCloseTo(ngon(r), 6);
    expect(area(T - EXIT_DEPTH)).toBeCloseTo(ngon(r), 6);
  });
  it('a countersunk mouth with a plugged exit: the cone stays, the exit is capped', () => {
    const open = first([SINK]);
    const { b, h } = first([{ ...SINK, exitPlug: true }]);
    const ts = tris(b, holeMesh(b, h, partGeometry(b).bodies));
    const cone = (x: Tri[], hh: Hole) => x.filter((t) => t.local.some((q) => near(depthOf(hh, q), 0))).length;
    expect(cone(ts, h)).toBe(cone(tris(open.b, holeMesh(open.b, open.h, partGeometry(open.b).bodies)), open.h));
    expect(cone(ts, h)).toBeGreaterThan(0);
    expect(ts.filter((t) => t.local.some((q) => near(radiusOf(h, q), R) && depthOf(h, q) > T - EXIT_DEPTH - 1e-6))).toEqual([]);
    expect(ts.filter((t) => t.local.every((q) => near(depthOf(h, q), T - EXIT_DEPTH))).reduce((s, t) => s + t.area, 0)).toBeCloseTo(ngon(r), 6);
  });
  it('a plugged row on a hole outside the stock draws exactly the unplugged hole (a plug never hides a fault)', () => {
    const faulted = first([{ ...EXIT, plug: true, exitPlug: true, inset: -1 }]);
    const open = first([{ ...EXIT, inset: -1 }]);
    expect(holeInStock(faulted.b, faulted.h)).toBe(false);
    expect(holeMesh(faulted.b, faulted.h, partGeometry(faulted.b).bodies)).toEqual(holeMesh(open.b, open.h, partGeometry(open.b).bodies));
    expect(plugFacesMesh(faulted.b, partGeometry(faulted.b).holes)).toEqual([]);
  });
});

describe('plugFacesMesh: the plug\'s flush face (spec §2)', () => {
  const faces = (b: Board) => plugFacesMesh(b, partGeometry(b).holes, stockChecks(b));
  it('an unplugged part: none', () => {
    expect(faces(side([EXIT]))).toEqual([]);
  });
  it('a plugged head: one entry in the part\'s wood, discs on the top face facing out, the rings\' area', () => {
    const b = side([{ ...ROW, plug: true }]);
    const out = faces(b);
    expect(out.map((e) => e.material)).toEqual([b.material]);
    const holes = partGeometry(b).holes;
    const up = worldDir(b, [0, 0, 1]);
    const ts = tris(b, out[0]!.mesh);
    for (const t of ts) {
      for (const q of t.local) expect(q[2]).toBeCloseTo(T, 6);
      expect(sameDir(t.normal, up)).toBe(true);
      // Wound along the normal (FrontSide): the triangle's own normal agrees.
      const [a, c, d] = t.world as [V3, V3, V3];
      const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const x = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
      expect(x[0]! * up[0] + x[1]! * up[1] + x[2]! * up[2]).toBeGreaterThan(0);
    }
    // No stray triangle: every one lies within some hole's ring, and each hole's disc covers its ring's area.
    const inDisc = (h: Hole, t: Tri) => t.local.every((q) => radiusOf(h, q) < R + 1e-6);
    for (const t of ts) expect(holes.some((h) => inDisc(h, t))).toBe(true);
    for (const h of holes) expect(ts.filter((t) => inDisc(h, t)).reduce((s, t) => s + t.area, 0)).toBeCloseTo(ngon(R), 6);
    expect(ts.reduce((s, t) => s + t.area, 0)).toBeCloseTo(2 * ngon(R), 6);
  });
  it('a plugged exit: discs on the bottom face, facing down', () => {
    const b = side([{ ...EXIT, exitPlug: true }]);
    const out = faces(b);
    expect(out).toHaveLength(1);
    const down = worldDir(b, [0, 0, -1]);
    const ts = tris(b, out[0]!.mesh);
    for (const t of ts) { for (const q of t.local) expect(q[2]).toBeCloseTo(0, 6); expect(sameDir(t.normal, down)).toBe(true); }
    expect(ts.reduce((s, t) => s + t.area, 0)).toBeCloseTo(2 * ngon(R), 6);
  });
  // Every posture and turn (the axisFrame's dims and signs), the head and the exit plugged.
  const turned: [Board['posture'], Board['rotation'], string, HoleRow[]][] = [];
  for (const posture of ['flat', 'on-edge', 'upright'] as const) for (const rotation of [0, 90, 180, 270] as const) {
    turned.push([posture, rotation, 'head', [{ ...ROW, plug: true }]], [posture, rotation, 'exit', [{ ...EXIT, exitPlug: true }]]);
  }
  it.each(turned)('grain matched (%s, %s°, %s plugged): each disc vertex takes the UV the face around it has at that point', (posture, rotation, _end, rows) => {
    const b = createBoard({ id: 's', name: 'Side', length: 30, width: 12, thickness: T, posture, rotation, holes: rows });
    const { bodies, holes } = partGeometry(b);
    const faceUV = new Map<string, string>();
    for (const body of bodies) {
      expect(drawsAsBox(b, body, holes)).toBe(false);
      const m = bodyMesh(b, body, holes, bodies);
      for (const g of m.groups) for (let i = g.start; i < g.start + g.count; i += 1) {
        faceUV.set(`${g.materialIndex}:${m.positions[3 * i]},${m.positions[3 * i + 1]},${m.positions[3 * i + 2]}`, `${m.uvs[2 * i]},${m.uvs[2 * i + 1]}`);
      }
    }
    const m = plugFacesMesh(b, holes)[0]!.mesh;
    let matched = 0;
    for (const g of m.groups) for (let i = g.start; i < g.start + g.count; i += 1) {
      const want = faceUV.get(`${g.materialIndex}:${m.positions[3 * i]},${m.positions[3 * i + 1]},${m.positions[3 * i + 2]}`);
      expect(want).toBeDefined();
      expect(`${m.uvs[2 * i]},${m.uvs[2 * i + 1]}`).toBe(want);
      matched += 1;
    }
    expect(matched).toBe(m.positions.length / 3);
    expect(matched).toBeGreaterThan(0);
  });
  // Fu 1100 (b): a plug in an END-grain face shows long grain: a face-grain slot, the grain along the end face's longer side
  // (the width's world axis here, 12" against 3/4"), the wood's face tile (16" along the grain, 6" across).
  const END: HoleRow = { id: 'e1', face: 'length', from: 'max', diameter: 3 / 16, depth: 1, along: 'width', alongFrom: 'min', station: 6,
    count: 1, pitch: 0, acrossFrom: 'min', inset: T / 2, head: 'counterbore', headDiameter: 3 / 8, headDepth: 1 / 4, plug: true };
  const ends: [Board['posture'], Board['rotation']][] = [];
  for (const posture of ['flat', 'on-edge', 'upright'] as const) for (const rotation of [0, 90, 180, 270] as const) ends.push([posture, rotation]);
  it.each(ends)('a plug in the end grain (%s, %s°): a face-grain slot, the grain along the end face\'s long side', (posture, rotation) => {
    const b = createBoard({ id: 's', name: 'Side', length: 30, width: 12, thickness: T, posture, rotation, holes: [END] });
    const out = faces(b);
    expect(out).toHaveLength(1);
    const m = out[0]!.mesh;
    const kinds = faceGrainKinds(b);
    expect(m.groups.length).toBeGreaterThan(0);
    for (const g of m.groups) expect(kinds[g.materialIndex]).toBe('face');
    // The end face's normal and its in-plane world axes: the long one (the width's) carries u at 1/16 per inch, the short v at 1/6.
    const along = worldDir(b, [1, 0, 0]), wide = worldDir(b, [0, 1, 0]), thick = worldDir(b, [0, 0, 1]);
    const ax = (d: V3) => d.findIndex((x) => Math.abs(x) > 0.5);
    const [n, lu, lv] = [ax(along), ax(wide), ax(thick)];
    const ts = tris(b, m);
    expect(ts.length).toBeGreaterThan(0);
    for (const t of ts) expect(Math.abs(t.normal[n]!)).toBeCloseTo(1, 6);
    const count = m.positions.length / 3;
    for (let i = 1; i < count; i += 1) {
      const dp = (k: number) => m.positions[3 * i + k]! - m.positions[k]!;
      expect(m.uvs[2 * i]! - m.uvs[0]!).toBeCloseTo(dp(lu) / 16, 6);
      expect(m.uvs[2 * i + 1]! - m.uvs[1]!).toBeCloseTo(dp(lv) / 6, 6);
    }
  });

  // Fu 1100 (c): a solid plug wood in a SHEET good takes its own wood's face tile (16" along the grain, 6" across) on every face,
  // the grain along the face's longer side, never the sheet's tiling (plywood's face 24 × 16, its edge's FIT, MDF's 8 × 8).
  const sheetRow = (face: 'thickness' | 'width' | 'length', extra: Partial<HoleRow> = {}): HoleRow => ({
    id: 'p', face, from: 'max', diameter: 3 / 16, depth: face === 'thickness' ? 0.5 : 1, along: face === 'length' ? 'width' : 'length',
    alongFrom: 'min', station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: face === 'thickness' ? 3 : T / 2,
    head: 'counterbore', headDiameter: 0.5, headDepth: 0.25, plug: true, plugMaterial: 'walnut', ...extra });
  /** The plug face's u and v per world inch along the face's long and short in-plane axes, checked over every vertex. */
  const tiled = (b: Board, normal: V3, long: V3, short: V3, tu: number, tv: number) => {
    const m = faces(b)[0]!.mesh;
    const ax = (d: V3) => worldDir(b, d).findIndex((x) => Math.abs(x) > 0.5);
    const [n, lu, lv] = [ax(normal), ax(long), ax(short)];
    expect(new Set([n, lu, lv]).size).toBe(3);
    const count = m.positions.length / 3;
    expect(count).toBeGreaterThan(0);
    for (let i = 1; i < count; i += 1) {
      const dp = (k: number) => m.positions[3 * i + k]! - m.positions[k]!;
      expect(m.uvs[2 * i]! - m.uvs[0]!).toBeCloseTo(dp(lu) / tu, 6);
      expect(m.uvs[2 * i + 1]! - m.uvs[1]!).toBeCloseTo(dp(lv) / tv, 6);
    }
    return m;
  };
  const sheets: [string, Board['posture'], Board['rotation']][] = [];
  for (const material of ['plywood', 'mdf']) for (const posture of ['flat', 'on-edge', 'upright'] as const) for (const rotation of [0, 90] as const) sheets.push([material, posture, rotation]);
  it.each(sheets)('a walnut plug in %s (%s, %s°): its own face tile on the top, the edge and the end, in a face-grain slot', (material, posture, rotation) => {
    const make = (row: HoleRow) => createBoard({ id: 's', name: 'Side', material, length: 30, width: 12, thickness: T, posture, rotation, holes: [row] });
    for (const [row, normal, long, short] of [
      [sheetRow('thickness'), [0, 0, 1], [1, 0, 0], [0, 1, 0]],
      [sheetRow('width'), [0, 1, 0], [1, 0, 0], [0, 0, 1]],
      [sheetRow('length'), [1, 0, 0], [0, 1, 0], [0, 0, 1]],
    ] as [HoleRow, V3, V3, V3][]) {
      const b = make(row);
      const m = tiled(b, normal, long, short, 16, 6);
      for (const g of m.groups) expect(faceGrainKinds(b)[g.materialIndex]).toBe('face');
    }
  });
  it('a plug in the part\'s own wood, or a solid wood in a solid part, keeps the face\'s own tiling (grain matched)', () => {
    // Plywood's own face: 24" along, 16" across; maple's face with a walnut plug: maple's 16 × 6 (one family: the same tiles).
    tiled(createBoard({ id: 's', name: 'Side', material: 'plywood', length: 30, width: 12, thickness: T, holes: [sheetRow('thickness', { plugMaterial: undefined })] }), [0, 0, 1], [1, 0, 0], [0, 1, 0], 24, 16);
    tiled(createBoard({ id: 's', name: 'Side', material: 'maple', length: 30, width: 12, thickness: T, holes: [sheetRow('width')] }), [0, 1, 0], [1, 0, 0], [0, 0, 1], 16, 4);
  });

  it('a picked plug wood: the entry is that wood\'s; rows of two woods give two entries', () => {
    expect(faces(side([{ ...ROW, plug: true, plugMaterial: 'walnut' }])).map((e) => e.material)).toEqual(['walnut']);
    const b = side([{ ...ROW, plug: true, plugMaterial: 'walnut' }, { ...ROW, id: 'r2', inset: 4, plug: true }]);
    const out = faces(b);
    expect(out.map((e) => e.material).sort()).toEqual([b.material, 'walnut'].sort());
    for (const e of out) expect(tris(b, e.mesh).reduce((s, t) => s + t.area, 0)).toBeCloseTo(2 * ngon(R), 6);
  });
});

/** Every directed edge matched by its reverse, compared as the Float32 numbers the GPU receives (mortiseWatertight's test). */
function unmatched(meshes: Float32Array[]): number {
  const count = new Map<string, number>();
  for (const p of meshes) {
    const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
    for (let t = 0; t < p.length / 9; t += 1) {
      const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
      for (let e = 0; e < 3; e += 1) { const edge = `${k[e]}|${k[(e + 1) % 3]}`; count.set(edge, (count.get(edge) ?? 0) + 1); }
    }
  }
  let n = 0;
  for (const [edge, c] of count) { const [a, z] = edge.split('|'); if ((count.get(`${z}|${a}`) ?? 0) !== c) n += 1; }
  return n;
}
const partMeshes = (b: Board, withPlugs = true): Float32Array[] => {
  const { bodies, holes } = partGeometry(b);
  const checks = stockChecks(b);
  return [
    ...(shapedPart(geometryBoard(b)) ? [partMesh(b, bodies, holes).positions] : bodies.map((body) => bodyMesh(b, body, holes, bodies).positions)),
    holesMesh(b, holes, bodies, checks)!.positions,
    ...(withPlugs ? plugFacesMesh(b, holes, checks).map((e) => e.mesh.positions) : []),
  ];
};

describe('a plugged part\'s mesh is watertight: body, holes and plug faces (every directed edge matched)', () => {
  const cases: [string, HoleRow[]][] = [
    ['unplugged (control)', [EXIT]],
    ['a plugged head', [{ ...ROW, plug: true }]],
    ['a plugged exit', [{ ...EXIT, exitPlug: true }]],
    ['both plugged', [{ ...EXIT, plug: true, exitPlug: true }]],
    ['a plugged head under an open exit', [{ ...EXIT, plug: true }]],
    ['a countersunk mouth with a plugged exit', [{ ...SINK, exitPlug: true }]],
    ['a blind plugged counterbore', [{ ...ROW, depth: 0.6, plug: true }]],
    ['a blind pointed plugged counterbore', [{ ...ROW, depth: 0.6, point: true, plug: true }]],
    ['a picked plug wood beside an unpicked one', [{ ...ROW, plug: true, plugMaterial: 'walnut' }, { ...EXIT, id: 'r2', inset: 4, plug: true, exitPlug: true }]],
  ];
  it.each(cases)('%s', (_n, rows) => {
    const b = side(rows);
    for (const h of partGeometry(b).holes) expect(holeInStock(b, h)).toBe(true);
    expect(unmatched(partMeshes(b))).toBe(0);
  });
  // A SHAPED part (its faces through curvedPart's merged planes): a split arch, the plugged rows on its broad face, one over the
  // strips' seams at mid-length.
  const apron = { length: 30, width: 5, thickness: T };
  const arched = (rows: HoleRow[]) => createBoard({ id: 'a', name: 'Apron', ...apron, curves: [{ id: 'c', ...defaultArch(apron)! }], holes: rows });
  it.each([
    ['a plugged head', [{ ...ROW, plug: true, station: 14, inset: 4 }]],
    ['both plugged', [{ ...EXIT, plug: true, exitPlug: true, station: 14, inset: 4 }]],
  ] as [string, HoleRow[]][])('a split arch with %s', (_n, rows) => {
    const b = arched(rows);
    expect(shapedPart(geometryBoard(b))).toBe(true);
    expect(partGeometry(b).bodies.length).toBeGreaterThan(1);
    for (const h of partGeometry(b).holes) expect(holeInStock(b, h)).toBe(true);
    expect(unmatched(partMeshes(b))).toBe(0);
  });
  it('without its face discs a plugged part is open (the discs close it)', () => {
    expect(unmatched(partMeshes(side([{ ...ROW, plug: true }]), false))).toBeGreaterThan(0);
  });
});

const sha = (b: Board): string => {
  const { bodies, holes } = partGeometry(b);
  const m = holesMesh(b, holes, bodies, stockChecks(b))!;
  const h = createHash('sha256');
  for (const a of [m.positions, m.normals, m.uvs]) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  h.update(JSON.stringify(m.groups));
  return h.digest('hex').slice(0, 16);
};

describe('an unplugged document draws its holes byte for byte as before fu 1085', () => {
  // Hashes taken on the branch BEFORE holeMesh learned plugs (2eb16581): an independent record of today's mesh.
  const cases: [string, HoleRow[], string][] = [
    ['a through counterbore', [ROW], 'ea21782a06456346'],
    ['a counterbore with a far-side counterbore', [EXIT], 'a4cd2d0b6a453629'],
    ['a countersink with a far-side counterbore', [SINK], 'c9b6b5f2b2b07eeb'],
    ['a blind pointed counterbore', [{ ...ROW, depth: 0.6, point: true }], '7afc2a07d2358984'],
    ['a blind counterbore', [{ ...ROW, depth: 0.6 }], 'b79c3e5e6acf0926'],
  ];
  it.each(cases)('%s', (_n, rows, want) => {
    expect(sha(side(rows))).toBe(want);
  });
});
