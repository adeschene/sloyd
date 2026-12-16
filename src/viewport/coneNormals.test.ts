import { axisFrame, boardExtents, cornerCurve, createBoard, fromWorldOffset, partGeometry } from '../document/document';
import type { Board, RoundTenon } from '../document/document';
import { taperedTenons } from '../document/roundTenons';
import { bodyMesh, partMesh } from './grainTiling';

/*
 * fu 1099 (g): a TAPERED round tenon's cone facets shade as one surface. Every expectation is written from the fixture's own
 * numbers: a 20 × 2 × 2 leg, the tenon's axis at the section's centre (1, 1), its cone's outward normal at a point
 * (k·u, ŵ, t̂) / √(1 + k²), k = tan(taper / 2), u toward the tip, (ŵ, t̂) the unit direction from the axis across the length.
 * A facet is told from the triangle's own geometry (its normal leans off the length axis, in the tenon's zone), never from the
 * code's tags.
 */
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3, taper: 6 };
const leg = (tenons: RoundTenon[], extra: Partial<Board> = {}): Board => createBoard({ name: 'Leg', length: 20, width: 2, thickness: 2, tenons, ...extra });
const k = Math.tan((6 * Math.PI) / 360);
const EPS = 2e-5;   // float32 positions and normals

interface Vert { p: Record<string, number>; n: Record<string, number>; g: Record<string, number> }
/** Every triangle of a mesh, its vertices board-local (length, width, thickness): positions through fromWorldOffset, normals by
 *  the frame's dims and signs (inv 44). */
function triangles(b: Board, m: { positions: Float32Array; normals?: Float32Array }): Vert[][] {
  const ext = boardExtents(b);
  const frame = axisFrame(b);
  const out: Vert[][] = [];
  for (let k3 = 0; k3 < m.positions.length / 3; k3 += 3) {
    // The triangle's own normal, from its WORLD positions (a frame that swaps two dims mirrors the winding), then as a normal.
    const w = [0, 1, 2].map((j) => [0, 1, 2].map((a) => m.positions[3 * (k3 + j) + a]!));
    const e1 = w[1]!.map((x, i) => x - w[0]![i]!), e2 = w[2]!.map((x, i) => x - w[0]![i]!);
    const gw = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    const gl = Math.hypot(...gw);
    const g: Record<string, number> = {};
    for (let a = 0; a < 3; a += 1) g[frame[a]!.dim] = (gw[a]! / gl) * (frame[a]!.reversed ? -1 : 1);
    const tri: Vert[] = [];
    for (let j = 0; j < 3; j += 1) {
      const p: Record<string, number> = {}, n: Record<string, number> = {};
      for (let a = 0; a < 3; a += 1) {
        const i = 3 * (k3 + j) + a;
        p[frame[a]!.dim] = fromWorldOffset(b, a, m.positions[i]! + ext[a]! / 2);
        n[frame[a]!.dim] = m.normals![i]! * (frame[a]!.reversed ? -1 : 1);
      }
      tri.push({ p, n, g });
    }
    out.push(tri);
  }
  return out;
}
const vec = (r: Record<string, number>) => [r.length!, r.width!, r.thickness!];
const geomNormal = (tri: Vert[]): number[] => vec(tri[0]!.g);
/** The cone's outward normal at a board-local point, for the tenon at `end`. */
function coneAt(p: number[], end: 'min' | 'max'): number[] {
  const u = end === 'max' ? 1 : -1;
  const ry = p[1]! - 1, rz = p[2]! - 1;
  const r = Math.hypot(ry, rz), m = Math.hypot(1, k);
  return [(k * u) / m, ry / r / m, rz / r / m];
}
const lean = (() => { const ck = Math.cos(Math.PI / 48) * k; return ck / Math.hypot(1, ck); })();
const near = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]!)) <= EPS;

/** Splits a part's triangles: cone facets (geometric normal leaning by the facet slope) and every other face. */
function classify(b: Board, meshes: { positions: Float32Array; normals?: Float32Array }[]) {
  const cone: Vert[][] = [], flat: Vert[][] = [];
  for (const m of meshes) {
    expect(m.normals).toBeDefined();
    for (const tri of triangles(b, m)) (Math.abs(Math.abs(geomNormal(tri)[0]!) - lean) <= 1e-4 ? cone : flat).push(tri);
  }
  return { cone, flat };
}
const meshes = (b: Board) => { const { bodies } = partGeometry(b); return bodies.map((x) => bodyMesh(b, x, [], bodies)); };

describe('a tapered tenon\'s cone shades as one surface (fu 1099 (g))', () => {
  for (const end of ['max', 'min'] as const) {
    it(`every cone vertex takes the cone's true normal; every other face stays flat (end ${end})`, () => {
      const b = leg([{ ...T, end }]);
      expect(taperedTenons(b)).toHaveLength(1);
      const { cone, flat } = classify(b, meshes(b));
      expect(cone.length).toBeGreaterThanOrEqual(48);
      for (const tri of cone) for (const v of tri) expect(near(vec(v.n), coneAt(vec(v.p), end))).toBe(true);
      // Not the facet's own normal: the slope term and the radial differ from it at a ring vertex.
      expect(cone.some((tri) => tri.some((v) => !near(vec(v.n), geomNormal(tri))))).toBe(true);
      for (const tri of flat) { const g = geomNormal(tri); for (const v of tri) expect(near(vec(v.n), g)).toBe(true); }
    });
  }

  it('two facets meeting at a ring vertex agree there; the shoulder ring keeps its flat cap', () => {
    const b = leg([T]);
    const { cone, flat } = classify(b, meshes(b));
    const seen = new Map<string, number[]>();
    for (const tri of cone) for (const v of tri) {
      const key = vec(v.p).map((x) => x.toFixed(4)).join(',');
      const was = seen.get(key);
      if (was) expect(near(was, vec(v.n))).toBe(true); else seen.set(key, vec(v.n));
    }
    // Every face on the shoulder plane (the stock's shoulder, and the seam to the tenon's body) square to the length, flat.
    const shoulder = flat.filter((tri) => tri.every((v) => Math.abs(v.p.length! - 17) <= EPS));
    expect(shoulder.length).toBeGreaterThan(0);
    for (const tri of shoulder) for (const v of tri) expect(near(vec(v.n).map(Math.abs), [1, 0, 0])).toBe(true);
  });

  it('a tenon at each end: each cone its own slope sign', () => {
    const b = leg([{ ...T, id: 'a', end: 'min', length: 2 }, T]);
    expect(taperedTenons(b)).toHaveLength(2);
    const { cone } = classify(b, meshes(b));
    for (const tri of cone) for (const v of tri) expect(near(vec(v.n), coneAt(vec(v.p), v.p.length! > 10 ? 'max' : 'min'))).toBe(true);
  });

  it('every posture and turn', () => {
    for (const posture of ['flat', 'on-edge', 'upright'] as const) for (const rotation of [0, 90, 180, 270] as const) {
      const b = leg([T], { posture, rotation });
      const { cone, flat } = classify(b, meshes(b));
      expect(cone.length).toBeGreaterThanOrEqual(48);
      for (const tri of cone) for (const v of tri) expect(near(vec(v.n), coneAt(vec(v.p), 'max'))).toBe(true);
      for (const tri of flat) { const g = geomNormal(tri); for (const v of tri) expect(near(vec(v.n), g)).toBe(true); }
    }
  });

  it('every body of the part carries normals (part-level), so a banded part keeps them (bandedMesh needs every mesh)', () => {
    const b = leg([T]);
    const ms = meshes(b);
    expect(ms.length).toBeGreaterThan(1);
    for (const m of ms) expect(m.normals).toBeDefined();
  });

  it('a curved part with a tapered tenon: its cone takes the cone\'s normal too (partMesh)', () => {
    const b = leg([T], { curves: [{ id: 'c', ...cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius: 0.5 }) }] });
    expect(taperedTenons(b)).toHaveLength(1);
    const { bodies, holes } = partGeometry(b);
    const { cone } = classify(b, [partMesh(b, bodies, holes)]);
    expect(cone.length).toBeGreaterThanOrEqual(48);
    for (const tri of cone) for (const v of tri) expect(near(vec(v.n), coneAt(vec(v.p), 'max'))).toBe(true);
  });

  it('a part with no tapered tenon returns no normals (byte for byte as before)', () => {
    const b = leg([], { angleCuts: [] });
    const { bodies } = partGeometry(b);
    for (const x of bodies) expect(bodyMesh(b, x, [], bodies).normals).toBeUndefined();
  });
});
