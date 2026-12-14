import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { buildDiagrams } from './diagram';
import { createBoard } from './document';
import { holeDrawingSegments } from './holeDrawing';
import { boardBodies, partGeometry } from './bodies';
import { holePieces, pieceRole } from './holes';
import { holeVoid, stockChecks } from './holeFaults';
import { sectionCaps } from './section';
import { bodyMesh, holeMesh, holesMesh } from '../viewport/grainTiling';
import type { Board, HoleRow } from './types';

// fu 1079, tilted-point spec §5. Flat at turn 0: length on X, thickness on Y (up), width on Z. A 3/4" socket in a 20 × 1½ ×
// 1½ leg from the top, 1" along a bit leaning 0.2 toward +length: the point runs on along the bit from the bottom disc.
const sock: HoleRow = { id: 's', face: 'thickness', from: 'max', diameter: 0.75, depth: 1, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75, tiltAlong: 0.2 };
const leg = (holes: HoleRow[]) => createBoard({ id: 'leg', length: 20, width: 1.5, thickness: 1.5, holes });
const ROWS = [['twist', { ...sock, point: true }], ['brad', { ...sock, point: 'brad' }]] as const;
const pointOf = (r: HoleRow) => { const b = leg([r]); return holePieces(partGeometry(b).holes[0]!).find((p) => pieceRole(p) === 'point')!; };
const apexOf = (r: HoleRow): [number, number, number] => {
  const p = pointOf(r);
  const l = Math.hypot(...p.bit);
  return [0, 1, 2].map((i) => p.centre[i]! + (p.depth * p.bit[i]!) / l) as [number, number, number];
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;

describe('a tilted point: Plans lines', () => {
  for (const [name, r] of ROWS) {
    it(`${name}: FRONT (across the tilt) draws two generators to the apex, in the flat lines' place for the bottom`, () => {
      const [x, , t] = apexOf(r);
      const segs = holeDrawingSegments(leg([r]), [0, 0, 1]);
      const gens = segs.filter(([a, b]) => (near(a[0], x) && near(a[1], t)) || (near(b[0], x) && near(b[1], t)));
      expect(gens).toHaveLength(2);
      expect(segs.length).toBe(holeDrawingSegments(leg([sock]), [0, 0, 1]).length + 2);
    });
  }
});

describe('a tilted point: the section cap through the axis', () => {
  for (const [name, r] of ROWS) {
    it(`${name}: has a vertex at the apex`, () => {
      const [x, , t] = apexOf(r);
      const e = (sectionCaps(leg([r]), { axis: 'front', at: 0.75, flip: false })?.outline ?? []).flatMap(([p, q]) => [p, q]);
      expect(e.some((p) => near(p[0], x, 1e-6) && near(p[1], t, 1e-6))).toBe(true);
    });
  }
});

describe('a tilted point: the viewport mesh', () => {
  const mesh = (b: Board) => holeMesh(b, partGeometry(b).holes[0]!, boardBodies(b));
  it('twist: a cone of 48 in place of the 46-triangle disc; brad: an annulus of 96 and a spur of 48', () => {
    const n = (r: HoleRow) => mesh(leg([r])).positions.length / 9;
    expect(n(ROWS[0][1])).toBe(n(sock) - 46 + 48);
    expect(n(ROWS[1][1])).toBe(n(sock) - 46 + 96 + 48);
  });
  for (const [name, r] of ROWS) {
    it(`${name}: reaches the apex, normals finite, and the part is watertight`, () => {
      const b = leg([r]);
      const m = mesh(b);
      expect(Array.from(m.normals).every(Number.isFinite)).toBe(true);
      const [x, w, t] = apexOf(r);
      const ys = Array.from({ length: m.positions.length / 3 }, (_, i) => [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!]);
      expect(ys.some((p) => near(p[0], x - 10, 1e-5) && near(p[1], t - 0.75, 1e-5) && near(p[2], w - 0.75, 1e-5))).toBe(true);
      const { bodies, holes } = partGeometry(b);
      const meshes = [...bodies.map((body) => bodyMesh(b, body, holes, bodies).positions), holesMesh(b, holes, bodies, stockChecks(b))!.positions];
      const count = new Map<string, number>();
      for (const p of meshes) {
        const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
        for (let k = 0; k < p.length / 9; k += 1) {
          const ks = [key(3 * k), key(3 * k + 1), key(3 * k + 2)];
          for (let e = 0; e < 3; e += 1) count.set(`${ks[e]}|${ks[(e + 1) % 3]}`, (count.get(`${ks[e]}|${ks[(e + 1) % 3]}`) ?? 0) + 1);
        }
      }
      const unmatched = [...count].filter(([edge, c]) => { const [a, z] = edge.split('|'); return (count.get(`${z}|${a}`) ?? 0) !== c; });
      expect(unmatched.length).toBe(0);
    });
  }
});

describe('a tilted point: the X-ray void', () => {
  for (const [name, r] of ROWS) {
    it(`${name}: ends at the apex`, () => {
      const b = leg([r]);
      const vs: (readonly number[])[] = holeVoid(b, partGeometry(b).holes[0]!).flatMap((p) => [...p.walls[0], ...p.walls[1], ...p.caps.flatMap((c) => c.outer)]).filter((v): v is NonNullable<typeof v> => v !== undefined);
      const [x, w, t] = apexOf(r);
      expect(Math.min(...vs.map((v) => v[2]!))).toBeCloseTo(t, 9);
      expect(vs.some((v) => near(v[0]!, x) && near(v[1]!, w) && near(v[2]!, t))).toBe(true);
    });
  }
});

describe('a tilted point: Plans generators in a view along the tilt are the true silhouette', () => {
  for (const [name, r] of ROWS) {
    it(`${name}: SIDE (along the length, oblique to the bit): every sample of the cone lies on one side of each generator`, () => {
      const d = [1, 0, 0];
      const apex = apexOf(r);
      const W = (p: readonly number[]) => [p[0]!, p[2]!, p[1]!];   // local (length, width, thickness) → world (X, Y up, Z)
      const A = W(apex);
      const gens = holeDrawingSegments(leg([r]), d).filter(([a, b]) => [a, b].some((q) => q.every((x, i) => near(x, A[i]!))));
      expect(gens).toHaveLength(2);
      // The cone's surface, sampled, projected to the view plane (Y, Z).
      const p = pointOf(r);
      const l = Math.hypot(...p.bit);
      const b = p.bit.map((x) => x / l);
      const w1 = [b[1]!, -b[0]!, 0].map((x) => x / Math.hypot(b[0]!, b[1]!));
      const w2 = [b[1]! * w1[2]! - b[2]! * w1[1]!, b[2]! * w1[0]! - b[0]! * w1[2]!, b[0]! * w1[1]! - b[1]! * w1[0]!];
      const pts: number[][] = [];
      for (let i = 0; i <= 20; i += 1) for (let k = 0; k < 90; k += 1) {
        const t = (p.depth * i) / 20; const rho = p.radius * (1 - t / p.depth); const th = (2 * Math.PI * k) / 90;
        const q = W([0, 1, 2].map((j) => p.centre[j]! + t * b[j]! + rho * (Math.cos(th) * w1[j]! + Math.sin(th) * w2[j]!)));
        pts.push([q[1]!, q[2]!]);
      }
      for (const [g0, g1] of gens) {
        const [a, e] = [[g0[1], g0[2]], [g1[1], g1[2]]] as [number[], number[]];
        const side = pts.map((q) => (e[0]! - a[0]!) * (q[1]! - a[1]!) - (e[1]! - a[1]!) * (q[0]! - a[0]!));
        expect(Math.min(...side) > -1e-9 || Math.max(...side) < 1e-9).toBe(true);
      }
    });
  }
  it('twist: TOP (nearly down the bit): the apex lies inside the base\'s outline, so no generators', () => {
    const A = apexOf(ROWS[0][1]);
    const segs = holeDrawingSegments(leg([ROWS[0][1]]), [0, 1, 0]);
    expect(segs.some(([a, b]) => [a, b].some((q) => near(q[0], A[0]) && near(q[2], A[1])))).toBe(false);
  });
});

describe('a tilted point: the part diagram', () => {
  const rabbet = { id: 'c1', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
  const sideOf = (r: HoleRow) => buildDiagrams({ ...leg([r]), cuts: [rabbet] }, IMPERIAL).find((v) => v.key === 'width|min')!.holeSides[0]!;
  for (const [name, r] of ROWS) {
    it(`${name}: the band's pointTri ends at the apex; its base points sit ±ρ about the bottom's centre`, () => {
      const s = sideOf(r);
      const [x, , t] = apexOf(r);
      const [b1, b2, ap] = s.pointTri!;
      expect(ap[0]).toBeCloseTo(x, 12);
      expect(ap[1]).toBeCloseTo(t, 12);
      const p = pointOf(r);
      expect(Math.hypot(b1[0] - b2[0], b1[1] - b2[1])).toBeCloseTo(2 * p.radius, 12);   // the bit lies in this view's plane
      expect((b1[0] + b2[0]) / 2).toBeCloseTo(p.centre[0], 12);
      expect((b1[1] + b2[1]) / 2).toBeCloseTo(p.centre[2], 12);
      if (name === 'twist') { expect(b1).toEqual(s.quad![1]); expect(b2).toEqual(s.quad![2]); }
      expect(s.v[0]).toBeLessThanOrEqual(t + 1e-12);   // the band's box holds the apex
    });
  }
  it('a flat tilted band has no pointTri', () => expect(sideOf(sock).pointTri).toBeUndefined());
});
