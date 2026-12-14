import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { holeDrawingSegments } from './holeDrawing';
import { boardBodies, partGeometry } from './bodies';
import { holeVoid } from './holeFaults';
import { sectionCaps } from './section';
import { buildDiagrams } from './diagram';
import { stockChecks } from './holeFaults';
import { bodyMesh, holeMesh, holesMesh } from '../viewport/grainTiling';
import type { Board, HoleRow } from './types';

// fu 1081, brad-point spec §7. Flat at turn 0: length on X, thickness on Y (up), width on Z. A 1/4" bore 3/8" deep from the
// top of a 3/4" part: the floor at y = 0.375, the spur D/8 = 1/32 in radius, its apex D/4 = 1/16 below the floor.
const pin: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
const brad: HoleRow = { ...pin, point: 'brad' };
const side = (holes: HoleRow[]) => createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75, holes });
const FLOOR = 0.375;
const APEX = FLOOR - 0.0625;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe('brad point: Plans lines', () => {
  it('across the axis: the flat lines (the floor kept) plus the spur\'s two generators from ±D/8 on the floor', () => {
    const flat = holeDrawingSegments(side([pin]), [0, 0, 1]);
    const segs = holeDrawingSegments(side([brad]), [0, 0, 1]);
    expect(segs).toHaveLength(flat.length + 2);
    const gens = segs.filter(([a, b]) => near(a[1], APEX) || near(b[1], APEX));
    expect(gens).toHaveLength(2);
    for (const [a, b] of gens) {
      const base = near(a[1], APEX) ? b : a;
      expect(Math.abs(base[0] - 5)).toBeCloseTo(0.03125, 12);
      expect(base[1]).toBeCloseTo(FLOOR, 12);
    }
  });
});

describe('brad point: the section cap through the axis', () => {
  const ends = (b: Board) => (sectionCaps(b, { axis: 'front', at: 2, flip: false })?.outline ?? []).flatMap(([p, q]) => [p, q]);
  it('has the apex, the spur\'s base corners, and the floor\'s outer corners', () => {
    const e = ends(side([brad]));
    const has = (x: number, y: number) => e.some((p) => Math.abs(p[0] - x) < 1e-6 && Math.abs(p[1] - y) < 1e-6);   // the floor's vertices sit 1e-7 shy, flat or not
    expect(has(5, APEX)).toBe(true);
    expect(has(5 - 0.03125, FLOOR) && has(5 + 0.03125, FLOOR)).toBe(true);
    expect(has(5 - 0.125, FLOOR) && has(5 + 0.125, FLOOR)).toBe(true);
  });
});

describe('brad point: the viewport mesh', () => {
  const mesh = (holes: HoleRow[], b = side(holes)) => holeMesh(b, partGeometry(b).holes[0]!, boardBodies(b));
  it('the floor is an annulus (96 triangles facing the mouth) and the spur a cone of 48, in place of the 46-triangle disc', () => {
    const flat = mesh([pin]);
    const m = mesh([brad]);
    const n = (x: { positions: Float32Array }) => x.positions.length / 9;
    expect(n(m)).toBe(n(flat) - 46 + 96 + 48);
    const up = (x: { normals: Float32Array }) => Array.from({ length: x.normals.length / 9 }, (_, t) => x.normals[9 * t + 1]!).filter((y) => y === 1).length;
    expect(up(m)).toBe(96);
    expect(Array.from(m.normals).every(Number.isFinite)).toBe(true);
  });
  it('a counterbored brad row: the same floor and spur under the head', () => {
    const cb: HoleRow = { ...pin, diameter: 0.1875, depth: 0.5, head: 'counterbore', headDiameter: 0.375, headDepth: 0.125 };
    expect(mesh([{ ...cb, point: 'brad' }]).positions.length / 9).toBe(mesh([cb]).positions.length / 9 - 46 + 96 + 48);
  });
  it('the part\'s mesh is watertight (every directed edge matched)', () => {
    for (const r of [brad, { ...pin, diameter: 0.1875, depth: 0.5, head: 'counterbore' as const, headDiameter: 0.375, headDepth: 0.125, point: 'brad' as const }]) {
      const b = side([r]);
      const { bodies, holes } = partGeometry(b);
      const meshes = [...bodies.map((body) => bodyMesh(b, body, holes, bodies).positions), holesMesh(b, holes, bodies, stockChecks(b))!.positions];
      const count = new Map<string, number>();
      for (const p of meshes) {
        const key = (i: number) => `${p[3 * i]},${p[3 * i + 1]},${p[3 * i + 2]}`;
        for (let t = 0; t < p.length / 9; t += 1) {
          const k = [key(3 * t), key(3 * t + 1), key(3 * t + 2)];
          for (let e = 0; e < 3; e += 1) count.set(`${k[e]}|${k[(e + 1) % 3]}`, (count.get(`${k[e]}|${k[(e + 1) % 3]}`) ?? 0) + 1);
        }
      }
      const unmatched = [...count].filter(([edge, n]) => { const [a, c] = edge.split('|'); return (count.get(`${c}|${a}`) ?? 0) !== n; });
      expect(unmatched.length).toBe(0);
    }
  });
});

describe('brad point: the X-ray void', () => {
  const voidOf = (r: HoleRow) => { const b = side([r]); return holeVoid(b, partGeometry(b).holes[0]!); };
  const low = (r: HoleRow) => Math.min(...voidOf(r).flatMap((p) => [...p.walls[0], ...p.walls[1]]).map((v) => v[2]));
  it('ends at the spur\'s apex, D/4 below the floor', () => expect(low(pin) - low(brad)).toBeCloseTo(0.0625, 12));
  it('the floor is a capped annulus between the bore and the spur', () => {
    const caps = voidOf(brad).flatMap((p) => p.caps);
    expect(caps.some((c) => c.inner !== undefined && c.outer.every((v) => Math.abs(v[2] - FLOOR) < 1e-9))).toBe(true);
  });
});

describe('brad point: the part diagram', () => {
  const rabbet = { id: 'c1', face: 'width' as const, from: 'min' as const, across: 'length' as const, offset: 0, width: 0.25, depth: 0.25, stopMin: 0, stopMax: 0 };
  it('the side band\'s point box is the spur\'s: ±D/8 across, D/4 beyond the floor', () => {
    const s = buildDiagrams({ ...side([brad]), cuts: [rabbet] }, IMPERIAL).find((v) => v.key === 'width|min')!.holeSides[0]!;
    expect(s.point!.v[0]).toBeCloseTo(APEX, 12);
    expect(s.point!.v[1]).toBeCloseTo(FLOOR, 12);
    expect(s.point!.h[0]).toBeCloseTo(5 - 0.03125, 12);
    expect(s.point!.h[1]).toBeCloseTo(5 + 0.03125, 12);
  });
});
