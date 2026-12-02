import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from '../document/document';
import type { Board, Mortise } from '../document/types';
import { bodyMesh, mortisesMesh } from './grainTiling';
import { mortiseFaults } from '../document/mortises';

/**
 * Round-ended mortises rebuild performance (fu 898, spec §2 anti-goal, inv 50: rebuild performance breaks silently). A drag of a
 * mortised part rebuilds its geometry (`partGeometry`: the shapes and their stadium rings) and its meshes (`bodyMesh` per body: the
 * stadium mouths triangulated into the faces; `mortisesMesh`: one wall per ring edge and the floor) every frame. Fixture: a 30" ×
 * 11 1/4" × 3/4" carcase side with twelve Domino (8 × 40) mortises along one EDGE, 20 mm deep, fault-free (`round`), against the same
 * mortises square (no `domino`, `square`: the master path). Each run MOVES the part by a micro-inch (a new board), then rebuilds.
 * The MINIMUM of 9 runs after 20 warm-ups (looseHalvesPerf's method).
 *
 * Measured 2026-12-02 (this file alone, `uptime` 1-min load about 2, `ROUND_PERF_LOG=1 --silent=false`), seven runs:
 * - square: 2.03, 2.10, 2.14, 2.23, 2.24, 2.39, 2.41 ms; round: 5.84, 5.87, 5.89, 5.95, 6.01, 6.11, 6.17 — median 5.95 → 3× = 17.85
 *   → 18 ms. Round is about 2.7× square: each mouth is a 50-vertex ring (a bore's 48), triangulated into the face as a bore's is.
 * - Found while measuring: mortises deeper than the stock (breaking out, FAULTED) leave the face to the `minusPrism` fallback, 22 ms
 *   for twelve round ones (16 ms of it the split); a faulted bore takes the same path. Recorded (fu 898 residue), not guarded here.
 * Mutation (the face's earcut path refused for a round mouth, every round face through the fallback): 29.4 ms, FAILS the bound.
 * Lowered only, never raised (inv 50).
 */
const D = (n: number) => n / 25.4;
const side = (round: boolean): Board => {
  const ms: Mortise[] = [];
  for (let i = 0; i < 12; i += 1) {
    ms.push({ id: `m${i}`, face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 2 + i * 2.3, acrossFrom: 'min', inset: 0.375, long: D(40) + D(5.5), short: D(8), depth: D(20), ...(round ? { domino: '8x40' as const } : {}) });
  }
  return createBoard({ id: 'S', name: 'Side', length: 30, width: 11.25, thickness: 0.75, mortises: ms });
};
let tick = 0;
function rebuild(b0: Board): number {
  tick += 1;
  const b = { ...b0, position: [tick * 1e-6, 0, 0] as Board['position'], mortises: b0.mortises!.map((m) => ({ ...m })) };
  const start = performance.now();
  const { bodies, holes, mortises } = partGeometry(b);
  for (const body of bodies) bodyMesh(b, body, holes, bodies);
  mortisesMesh(b, mortises, bodies);
  return performance.now() - start;
}
function minOf9(b: Board): number {
  for (let i = 0; i < 20; i += 1) rebuild(b);
  return Math.min(...Array.from({ length: 9 }, () => rebuild(b)));
}
const ROUND_BOUND = 18;

describe('round-ended mortises perf: a mortised part rebuilt per drag frame', () => {
  it('the fixture: twelve fault-free round mortises, each carrying its stadium', () => {
    const b = side(true);
    for (const m of b.mortises!) expect(mortiseFaults(b, m)).toEqual([]);
    expect(partGeometry(b).mortises.filter((s) => s.round)).toHaveLength(12);
    expect(partGeometry(side(false)).mortises.filter((s) => s.round)).toHaveLength(0);
  });
  it(`twelve round mortises: at most ${ROUND_BOUND} ms (the minimum of 9)`, () => {
    const square = minOf9(side(false));
    const min = minOf9(side(true));
    if (process.env.ROUND_PERF_LOG) console.log(`ROUND_PERF square ${square.toFixed(3)} round ${min.toFixed(3)}`);
    expect(min).toBeLessThanOrEqual(ROUND_BOUND);
  });
});
