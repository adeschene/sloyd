import { describe, expect, it } from 'vitest';
import { boardCenter, createBoard } from '../document/document';
import { boardBodies, partGeometry } from '../document/bodies';
import { cutEntry, cutHoleRims } from '../document/holeFaults';
import { holeInstances } from '../document/holes';
import { fromWorld } from '../document/snapPoints';
import { holeMesh } from './grainTiling';
import type { AngleCut, HoleRow } from '../document/types';

/** A bore entering through an end cut's face (aprons spec §3.4) takes holeMesh's clipped path: no vertex in the waste. */
describe('holeMesh: a bore entering through an end cut', () => {
  const T12 = Math.tan((12 * Math.PI) / 180);
  const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
  const row: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 3, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
  const b = createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER], holes: [row] });
  const h = holeInstances(b, row)[0]!;

  it('every vertex is on the kept side of the miter', () => {
    const e = cutEntry(b, h)!;
    expect(e).not.toBeNull();
    const m = holeMesh(b, h, boardBodies(b));
    const c = boardCenter(b);
    expect(m.positions.length).toBeGreaterThan(0);
    let onPlane = 0;
    for (let i = 0; i < m.positions.length; i += 3) {
      const q = fromWorld(b, [m.positions[i]! + c[0], m.positions[i + 1]! + c[1], m.positions[i + 2]! + c[2]]);
      const f = e.n[0] * q.length + e.n[1] * q.width + e.n[2] * q.thickness + e.d;
      expect(f).toBeGreaterThanOrEqual(-1e-5);   // Float32 positions
      if (Math.abs(f) < 1e-5) onPlane += 1;
    }
    expect(onPlane).toBeGreaterThan(0);   // the wall begins on the cut face
  });
});

/** Fu 1099 (e): a REAMED bore entering through its end miter. The mesh cuts the cone at the cut face; the viewport's rims
 *  (`cutHoleRims`, now slid along each generator) sit on the mesh's own mouth vertices (inv 16: a line only on a drawn edge). */
describe('holeMesh: a reamed bore entering through an end cut (fu 1099 (e))', () => {
  const T12 = Math.tan((12 * Math.PI) / 180);
  const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
  for (const tilt of [{}, { tiltAlong: 0.1 }]) {
    const row: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 2, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, taper: 6, ...tilt };
    const b = createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [MITER], holes: [row] });
    const h = partGeometry(b).holes[0]!;
    it(`every rim vertex on the cut face is a mesh vertex (${'tiltAlong' in tilt ? 'tilted' : 'square'})`, () => {
      const e = cutEntry(b, h)!;
      expect(e).not.toBeNull();
      const m = holeMesh(b, h, boardBodies(b));
      const c = boardCenter(b);
      const verts: [number, number, number][] = [];
      for (let i = 0; i < m.positions.length; i += 3) {
        const q = fromWorld(b, [m.positions[i]! + c[0], m.positions[i + 1]! + c[1], m.positions[i + 2]! + c[2]]);
        verts.push([q.length, q.width, q.thickness]);
      }
      const mouth = cutHoleRims(b, h).flat().filter((p) => Math.abs(e.n[0] * p[0] + e.n[1] * p[1] + e.n[2] * p[2] + e.d) < 1e-9);
      expect(mouth.length).toBeGreaterThan(0);
      for (const p of mouth) expect(Math.min(...verts.map((v) => Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2])))).toBeLessThan(1e-5);
    });
  }
});
