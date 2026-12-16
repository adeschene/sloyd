import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { boardExtents, createBoard, partGeometry } from '../document/document';
import { HOLE_SEGMENTS, camGroove, defaultCounterboredScrew, defaultCountersunkScrew, holePieces, holeRing, mm, type Hole } from '../document/holes';
import { holeVoid } from '../document/document';
import type { V3 } from '../document/angleCuts';
import { camPart, hafele } from '../document/camBoltFixtures';
import type { AngleCut, Board, HoleRow } from '../document/types';
import { drawsVoid, holeVoidGeometry } from './holeVoids';

/*
 * fu 830: the X-ray ghost of a part's holes. Bounds come from outside the code under test: an edge count (a closed surface
 * uses every edge twice) and the n-gon prism's / frustum's own volume formula.
 */
const ROW: HoleRow = {
  id: 'r', face: 'thickness', from: 'max', diameter: 0.5, depth: 0.5, along: 'length', alongFrom: 'min',
  station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: 2,
};
const withRows = (rows: HoleRow[], over: Partial<Board> = {}): Board =>
  ({ ...createBoard({ id: 'p', length: 12, width: 4, thickness: 1.75 }), ...over, holes: rows });
const T12 = Math.tan((12 * Math.PI) / 180);
const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
const entering = (): Board => ({
  ...createBoard({ id: 'e', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER] }),
  holes: [{ id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1.5, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 }],
});
const headed = (head: 'counterbore' | 'countersink'): Board => {
  const b = withRows([]);
  const r = head === 'counterbore' ? defaultCounterboredScrew(b, false) : defaultCountersunkScrew(b, false);
  return withRows([{ ...r, id: 'r', depth: 1.25 }]);
};
const geo = (b: Board): THREE.BufferGeometry => {
  const g = holeVoidGeometry(b, partGeometry(b).holes);
  expect(g).not.toBeNull();
  return g!;
};
const tris = (g: THREE.BufferGeometry): number[][] => {
  const a = g.getAttribute('position').array as ArrayLike<number>;
  const out: number[][] = [];
  for (let i = 0; i < a.length; i += 9) out.push(Array.from({ length: 9 }, (_, k) => a[i + k]!));
  return out;
};
/** How many triangles use each undirected edge (positions quantised to 1e-6). */
function edgeUses(g: THREE.BufferGeometry): number[] {
  const key = (t: number[], i: number) => [t[3 * i]!, t[3 * i + 1]!, t[3 * i + 2]!].map((x) => Math.round(x * 1e6)).join(',');
  const uses = new Map<string, number>();
  for (const t of tris(g)) {
    for (let i = 0; i < 3; i += 1) {
      const [p, q] = [key(t, i), key(t, (i + 1) % 3)];
      const k = p < q ? `${p}|${q}` : `${q}|${p}`;
      uses.set(k, (uses.get(k) ?? 0) + 1);
    }
  }
  return [...uses.values()];
}
const volume = (g: THREE.BufferGeometry): number => tris(g).reduce((s, t) => {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t as [number, number, number, number, number, number, number, number, number];
  return s + (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
}, 0);
const N = HOLE_SEGMENTS;
/** Positions are Float32: relative agreement to 1e-6 (a flipped winding is negative; a missing piece is far off). */
const near = (v: number, want: number) => expect(Math.abs(v - want) / want).toBeLessThan(1e-6);
const prism = (r: number, d: number) => (N / 2) * r * r * Math.sin((2 * Math.PI) / N) * d;

describe('holeVoidGeometry (fu 830)', () => {
  it.each<[string, () => Board]>([
    ['blind square', () => withRows([ROW])],
    ['through', () => withRows([{ ...ROW, depth: 'through' }])],
    ['tilted blind', () => withRows([{ ...ROW, tiltAlong: 0.2 }])],
    ['counterbore', () => headed('counterbore')],
    ['countersink', () => headed('countersink')],
    ['entering', entering],
  ])('watertight: %s', (_, make) => {
    const uses = edgeUses(geo(make()));
    expect(uses.length).toBeGreaterThan(0);
    expect(uses.every((n) => n === 2)).toBe(true);
  });

  it('a cam bolt is the one open void: its far loop is used once', () => {
    const b = camPart({ holes: [camPart().holes[1]!, camPart().holes[0]!] });
    const holes = partGeometry(b).holes;
    const bolt = holes.filter((h) => h.mate?.role === 'cam')[0]!;
    const uses = edgeUses(holeVoidGeometry(b, [bolt])!);
    expect(uses.filter((n) => n === 1).length).toBe(N);
    expect(uses.filter((n) => n !== 1).every((n) => n === 2)).toBe(true);
  });

  it("signed volume is the n-gon prism's: blind square bore", () => {
    near(volume(geo(withRows([ROW]))), prism(0.25, 0.5));
  });

  it("signed volume: a counterbore is its head prism plus the rest of its bore", () => {
    // The preset is plugged (fu 573); an UNPLUGGED row keeps its head void.
    const { plug: _plug, ...open } = headed('counterbore').holes[0]!;
    const b = withRows([open]);
    const h = partGeometry(b).holes[0]!;
    const [head, bore] = holePieces(h) as [Hole, Hole];
    near(volume(geo(b)), prism(head.radius, head.depth) + prism(bore.radius, bore.depth));
  });

  it('signed volume: a PLUGGED counterbore (fu 1085) is its bore alone, the head solid wood', () => {
    const b = headed('counterbore');
    expect(b.holes[0]!.plug).toBe(true);
    const bore = holePieces(partGeometry(b).holes[0]!)[1]!;
    near(volume(geo(b)), prism(bore.radius, bore.depth));
  });

  // fu 1085: a plugged counterbore is solid wood. One hole per case (geo draws every hole), 3/4 thick: counterbore 3/8 x 3/8
  // (radius 3/16), bore radius 3/32, exit counterbore 3/8 x 1/8; the bore runs 3/4 - 3/8 - 1/8 = 1/4 between them.
  const EXITROW: HoleRow = { ...ROW, id: 'r', diameter: 3 / 16, depth: 'through', count: 1, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8, exitHead: 'counterbore', exitHeadDiameter: 3 / 8, exitHeadDepth: 1 / 8 };
  const slab = (r: HoleRow) => withRows([r], { length: 12, width: 4, thickness: 0.75 });
  const cases: [string, HoleRow, number][] = [
    ['open exit row', EXITROW, prism(3 / 16, 3 / 8) + prism(3 / 32, 1 / 4) + prism(3 / 16, 1 / 8)],
    ['plugged exit only', { ...EXITROW, exitPlug: true }, prism(3 / 16, 3 / 8) + prism(3 / 32, 1 / 4)],
    ['plugged head only', { ...EXITROW, plug: true }, prism(3 / 32, 1 / 4) + prism(3 / 16, 1 / 8)],
    ['both plugged', { ...EXITROW, plug: true, exitPlug: true }, prism(3 / 32, 1 / 4)],
  ];
  it.each(cases)('plugged void (fu 1085): %s is watertight and has the open prisms\' volume', (_, row, want) => {
    const g = geo(slab(row));
    expect(edgeUses(g).every((n) => n === 2)).toBe(true);
    near(volume(g), want);
  });

  it('signed volume: a countersink is its n-gon frustum plus the rest of its bore', () => {
    const b = headed('countersink');
    const h = partGeometry(b).holes[0]!;
    const [head, bore] = holePieces(h) as [Hole, Hole];
    const R = head.radius, r = head.tip!;
    const frustum = (N / 2) * Math.sin((2 * Math.PI) / N) * (head.depth / 3) * (R * R + R * r + r * r);
    near(volume(geo(b)), frustum + prism(bore.radius, bore.depth));
  });

  it('a faulted hole draws no void', () => {
    const deep: HoleRow = { ...ROW, id: 'd', depth: 2.5 }; // deeper than the 1.75 stock: breaks out, a kept fault
    expect(holeVoidGeometry(withRows([deep]), partGeometry(withRows([deep])).holes)).toBeNull();
    const both = withRows([ROW, { ...deep, station: 8 }]);
    near(volume(geo(both)), prism(0.25, 0.5));
  });

  it('an entering bore draws a void only when it has no fault of its own', () => {
    expect(holeVoidGeometry(entering(), partGeometry(entering()).holes)).not.toBeNull();
    const deep = entering();
    deep.holes = [{ ...deep.holes[0]!, depth: 25 }]; // past the far end of the 20" part: breaks out, a kept fault
    expect(holeVoidGeometry(deep, partGeometry(deep).holes)).toBeNull();
  });

  it("in the board's own frame: every vertex within the centred extents", () => {
    const b = withRows([ROW], { position: [30, 5, -12], rotation: 90, posture: 'on-edge' } as Partial<Board>);
    const [ex, ey, ez] = boardExtents(b);
    const a = geo(b).getAttribute('position').array as ArrayLike<number>;
    for (let i = 0; i < a.length; i += 3) {
      expect(Math.abs(a[i]!)).toBeLessThanOrEqual(ex / 2 + 1e-9);
      expect(Math.abs(a[i + 1]!)).toBeLessThanOrEqual(ey / 2 + 1e-9);
      expect(Math.abs(a[i + 2]!)).toBeLessThanOrEqual(ez / 2 + 1e-9);
    }
    // the turn's map may reflect an axis: the winding is judged after it, so the volume stays positive
    near(volume(geo(b)), prism(0.25, 0.5));
  });
});

/*
 * fu 599 (spec §5.5): a dipping pair. Bounds from outside the emitter: the n-gon prism's own area formulas and the cap
 * polygon's shoelace area (in the floor plane), and a triangle count from the pieces' ring lengths.
 */
const triArea = (t: number[]) => {
  const u = [t[3]! - t[0]!, t[4]! - t[1]!, t[5]! - t[2]!]; const v = [t[6]! - t[0]!, t[7]! - t[1]!, t[8]! - t[2]!];
  return Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2;
};
/** A planar polygon's area by the shoelace sum over the two coordinates other than `drop`. */
const shoelace = (poly: readonly V3[], drop: number) => {
  const [u, v] = [0, 1, 2].filter((i) => i !== drop) as [number, number];
  let s = 0;
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]!; s += p[u]! * q[v]! - q[u]! * p[v]!; });
  return Math.abs(s) / 2;
};
const dipPair = (b: Board) => {
  const holes = partGeometry(b).holes;
  const bolt = holes.find((h) => h.mate?.role === 'cam')!;
  const cam = holes.find((h) => h.mate?.role === 'bolt' && h.index === bolt.index)!;
  return { cam, bolt };
};

describe('holeVoidGeometry of a dipping cam pair (fu 599)', () => {
  it.each<[string, () => Board]>([['Häfele', () => hafele(0.75)], ['deep', () => hafele(0.75, mm(10.5))]])(
    "the cam's floor is its notched polygon, triangulated whole and once: %s", (_, make) => {
      const b = make();
      const { cam } = dipPair(b);
      const poly = holeVoid(b, cam)[0]!.caps[1]!.polygon!;
      const g = holeVoidGeometry(b, [cam])!;
      const ts = tris(g);
      expect(ts.length).toBe(2 * N + (N - 2) + (poly.length - 2));
      const R = cam.radius;
      const side = 2 * R * Math.sin(Math.PI / N);
      const ngon = (N / 2) * R * R * Math.sin((2 * Math.PI) / N);
      const a = ['length', 'width', 'thickness'].indexOf(cam.axis);
      const floor = shoelace(poly, a);
      expect(floor).toBeLessThan(ngon);                        // the notch is out of it
      near(ts.reduce((s, t) => s + triArea(t), 0), N * side * cam.depth + ngon + floor);
    });

  it.each<[string, () => Board]>([['Häfele', () => hafele(0.75)], ['deep', () => hafele(0.75, mm(10.5))]])(
    'the bolt draws no face in the floor plane, and every triangle its pieces count: %s', (_, make) => {
      const b = make();
      const { cam, bolt } = dipPair(b);
      expect(camGroove(bolt)!.case).toBe('dipping');
      // The floor's local coordinate: the cam alone has exactly two values on its axis, the mouth's (on the stock face) and
      // the floor's (inside the stock).
      const cg = tris(holeVoidGeometry(b, [cam])!);
      const ext = boardExtents(b);
      let floor = NaN; let axis = -1;
      for (const x of [0, 1, 2]) {
        const vals = [...new Set(cg.flatMap((t) => [t[x]!, t[x + 3]!, t[x + 6]!]))];
        if (vals.length === 2) { axis = x; floor = vals.find((v) => Math.abs(v) < ext[x]! / 2 - 1e-6)!; }
      }
      expect(axis).toBeGreaterThanOrEqual(0);
      const ts = tris(holeVoidGeometry(b, [bolt])!);
      const onFloor = (t: number[]) => [0, 1, 2].every((k) => Math.abs(t[3 * k + axis]! - floor) < 1e-6);
      expect(ts.filter(onFloor)).toEqual([]);
      const [above, under] = holeVoid(b, bolt);
      const A = above!.walls[0].length; const B = under!.walls[0].length;
      expect(ts.length).toBe(2 * (A - 1) + (A - 2) + 2 * (B - 1) + 2 * (B - 2));
    });
});

/*
 * fu 1098 (e): a clean OPEN notch draws its void, cut back to the stock at the edge it opens through and left open there.
 * Bounds from outside the emitter: the open side's four boundary edges (two cap chords, two wall seams) are each used once,
 * every other edge twice; the volume is the clipped n-gon's own shoelace area (clipped here, in the test) times the depth.
 */
const notchRow = (over: Partial<HoleRow> = {}): HoleRow => ({ ...ROW, id: 'n', diameter: 1, acrossFrom: 'min', inset: 0.25, open: true, ...over });
/** The n-gon of radius r about (cx, cy), clipped to y ≥ 0, by its own shoelace area: the holeRing phase is read from the ring. */
const clippedArea = (ring: readonly V3[]) => {
  const pts: [number, number][] = [];
  for (let k = 0; k < ring.length; k += 1) {
    const p = ring[k]!, q = ring[(k + 1) % ring.length]!;
    if (p[1] >= 0) pts.push([p[0], p[1]]);
    if ((p[1] >= 0) !== (q[1] >= 0)) { const t = p[1] / (p[1] - q[1]); pts.push([p[0] + t * (q[0] - p[0]), 0]); }
  }
  let a = 0;
  for (let k = 0; k < pts.length; k += 1) { const [x0, y0] = pts[k]!, [x1, y1] = pts[(k + 1) % pts.length]!; a += x0 * y1 - x1 * y0; }
  return Math.abs(a) / 2;
};

describe('holeVoidGeometry of an open notch (fu 1098 (e))', () => {
  it.each<[string, Partial<HoleRow>]>([
    ['stopped', {}],
    ['through', { depth: 'through' }],
    ['a half-hole (centre on the edge)', { inset: 0 }],
  ])('%s: drawn, open on the edge side only (four edges used once), inside the stock', (_, over) => {
    const b = withRows([notchRow(over)]);
    const h = partGeometry(b).holes[0]!;
    expect(drawsVoid(b, h)).toBe(true);
    const g = geo(b);
    const uses = edgeUses(g);
    expect(uses.filter((n) => n === 1).length).toBe(4);
    expect(uses.filter((n) => n !== 1).every((n) => n === 2)).toBe(true);
    const [ex, ey, ez] = boardExtents(b);
    const a = g.getAttribute('position').array as ArrayLike<number>;
    for (let i = 0; i < a.length; i += 3) {
      expect(Math.abs(a[i]!)).toBeLessThanOrEqual(ex / 2 + 1e-6);
      expect(Math.abs(a[i + 1]!)).toBeLessThanOrEqual(ey / 2 + 1e-6);
      expect(Math.abs(a[i + 2]!)).toBeLessThanOrEqual(ez / 2 + 1e-6);
    }
  });
  it("signed volume: the clipped n-gon's area times the depth", () => {
    const b = withRows([notchRow()]);
    const h = partGeometry(b).holes[0]!;
    // The surface is OPEN on the edge side, so the divergence sum depends on its origin: taken ON the open face's plane (a
    // vertex of an edge used once), the missing face adds nothing and the sum is the solid's volume.
    const g = geo(b);
    const t = tris(g);
    const k = (t: number[], i: number) => [t[3 * i]!, t[3 * i + 1]!, t[3 * i + 2]!].map((x) => Math.round(x * 1e6)).join(',');
    const count = new Map<string, number>();
    for (const x of t) for (let i = 0; i < 3; i += 1) { const e = [k(x, i), k(x, (i + 1) % 3)].sort().join('|'); count.set(e, (count.get(e) ?? 0) + 1); }
    const o = [...count].find(([, c]) => c === 1)![0].split('|')[0]!.split(',').map((x) => Number(x) / 1e6);
    const v = t.reduce((sum, x) => {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = x.map((c, i) => c - o[i % 3]!) as [number, number, number, number, number, number, number, number, number];
      return sum + (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    }, 0);
    expect(Math.abs(v - clippedArea(holeRing(h, 0)) * 0.5) / (clippedArea(holeRing(h, 0)) * 0.5)).toBeLessThan(1e-5);
  });
  it('its rims go with the clean holes (depth-tested), and a faulted notch (a corner) draws none', () => {
    const corner = withRows([notchRow({ station: 0.25 })]);
    expect(drawsVoid(corner, partGeometry(corner).holes[0]!)).toBe(false);
    expect(holeVoidGeometry(corner, partGeometry(corner).holes)).toBeNull();
    const closed = withRows([{ ...notchRow(), open: undefined }]);
    expect(holeVoidGeometry(closed, partGeometry(closed).holes)).toBeNull();
  });
  it('a notch through a banded side (fu 1098 (b)) draws its void too', () => {
    const b = withRows([notchRow()], { bands: [{ side: { across: 'width', from: 'min' }, type: 't' }] });
    expect(drawsVoid(b, partGeometry(b).holes[0]!)).toBe(true);
  });
});
