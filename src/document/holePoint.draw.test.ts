import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { DRAWING_HOLE_SEGMENTS, holeDrawingSegments } from './holeDrawing';
import { boardBodies, partGeometry } from './bodies';
import { pointReach } from './holes';
import { holeVoid } from './holeFaults';
import { sectionCaps } from './section';
import { holeMesh } from '../viewport/grainTiling';
import type { HoleRow } from './types';

// fu 334, pointed bottoms spec §7; plan Task 3 (RF4). Flat at turn 0: length on X, thickness on Y (up), width on Z.
const pin: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 };
const pointed: HoleRow = { ...pin, point: true };
const side = (holes: HoleRow[]) => createBoard({ id: 's', length: 30, width: 11.25, thickness: 0.75, holes });
const APEX = 0.75 - 0.375 - pointReach({ point: true, diameter: 0.25 });

describe('pointed bottoms: Plans lines (spec §7)', () => {
  it('across the axis (FRONT): the flat lines plus two generators meeting at the apex', () => {
    const flat = holeDrawingSegments(side([pin]), [0, 0, 1]);
    const segs = holeDrawingSegments(side([pointed]), [0, 0, 1]);
    expect(segs).toHaveLength(flat.length + 2);
    const gens = segs.filter(([a, b]) => Math.abs(a[1] - APEX) < 1e-9 || Math.abs(b[1] - APEX) < 1e-9);
    expect(gens).toHaveLength(2);
    for (const [a, b] of gens) {
      const apex = Math.abs(a[1] - APEX) < 1e-9 ? a : b;
      const base = apex === a ? b : a;
      expect(apex[0]).toBeCloseTo(5, 12);
      expect(Math.abs(base[0] - 5)).toBeCloseTo(0.125, 12);
      expect(base[1]).toBeCloseTo(0.375, 12);
    }
  });
  it('down the axis (TOP): the rims only, no line at the apex', () => {
    const segs = holeDrawingSegments(side([pointed]), [0, 1, 0]);
    expect(segs).toHaveLength(2 * DRAWING_HOLE_SEGMENTS);
    expect(segs.some(([a, b]) => Math.abs(a[1] - APEX) < 1e-9 || Math.abs(b[1] - APEX) < 1e-9)).toBe(false);
  });
});

describe('pointed bottoms: the section cap (RF4)', () => {
  const ends = (b: ReturnType<typeof side>, at: number) => (sectionCaps(b, { axis: 'front', at, flip: false })?.outline ?? []).flatMap(([p, q]) => [p, q]);
  it('a cut through the axis has a vertex at the apex, below the bore', () => {
    expect(ends(side([pointed]), 2).some((p) => Math.abs(p[0] - 5) < 1e-9 && Math.abs(p[1] - APEX) < 1e-9)).toBe(true);
    expect(ends(side([pin]), 2).some((p) => p[1] > 1e-9 && p[1] < 0.375 - 1e-6 && Math.abs(p[0] - 5) < 0.2)).toBe(false);
  });
  it('a cut just past the radius draws what an undrilled board draws', () => {
    const at = 2 + 0.125 + 1e-3;
    expect(sectionCaps(side([pointed]), { axis: 'front', at, flip: false })).toEqual(sectionCaps(side([]), { axis: 'front', at, flip: false }));
  });
});

describe('pointed bottoms: the viewport mesh and the X-ray void', () => {
  const tris = (holes: HoleRow[]) => {
    const b = side(holes);
    const m = holeMesh(b, partGeometry(b).holes[0]!, boardBodies(b));
    return { n: m.positions.length / 9, normals: m.normals };
  };
  it('a pointed hole has a cone of 48 triangles in place of the bottom disc', () => {
    const flat = tris([pin]);
    const p = tris([pointed]);
    expect(p.n).toBe(flat.n - (48 - 2) + 48);
    expect(Array.from(p.normals).every(Number.isFinite)).toBe(true);
  });
  it('the X-ray void ends in the cone', () => {
    const low = (r: HoleRow) => {
      const b = side([r]);
      return Math.min(...holeVoid(b, partGeometry(b).holes[0]!).flatMap((p) => [...p.walls[0], ...p.walls[1]]).map((v) => v[2]));   // part-local: thickness is the third
    };
    expect(low(pin) - low(pointed)).toBeCloseTo(pointReach({ point: true, diameter: 0.25 }), 12);
  });
});
