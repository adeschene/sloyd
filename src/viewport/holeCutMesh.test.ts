import { describe, expect, it } from 'vitest';
import { boardCenter, createBoard } from '../document/document';
import { boardBodies } from '../document/bodies';
import { cutEntry } from '../document/holeFaults';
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
