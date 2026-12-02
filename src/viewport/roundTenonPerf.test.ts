import { describe, expect, it } from 'vitest';
import { createBoard, partGeometry } from '../document/document';
import type { Board, RectTenon } from '../document/types';
import { bodyMesh } from './grainTiling';
import { builtRectTenons } from '../document/rectTenons';

/**
 * Round-edged cut tenons rebuild performance (fu 926, spec §2 anti-goal, inv 50: rebuild performance breaks silently). A drag of a
 * tenoned rail rebuilds its geometry (`partGeometry`: the bodies cut by each tenon's stadium planes, and the EDGES, where a round
 * tenon's arc facets are judged by the smooth rule) and its meshes (`bodyMesh` per body) every frame. Fixture: four 14" × 3" × 3/4"
 * rails, each with a 1/4" × 2" × 1" tenon at both ends (eight tenons), round against square. Each run MOVES the rails by a
 * micro-inch (new boards), then rebuilds all four. The MINIMUM of 9 runs after 20 warm-ups (roundMortisePerf's method).
 *
 * Measured 2026-12-02 (this file alone, `uptime` 1-min load about 4, `ROUND_PERF_LOG=1 --silent=false`), seven runs:
 * - square: 0.58, 0.68, 0.69, 0.69, 0.76, 1.04, 1.12 ms; round: 2.19, 3.23, 3.24, 3.25, 3.30, 3.44, 3.47 — median 3.25 → 3× = 9.74
 *   → 10 ms. Round is about 4.7× square: each tenon's end piece is cut by 50 stadium planes (a square one's four), and its edges
 *   judged by the smooth rule.
 * Mutations: four times the chords per end (`HOLE_SEGMENTS * 2`) runs 5.3–5.8 ms, under the bound (the guard is for a real
 * regression, not a few more facets); sixteen times (`HOLE_SEGMENTS * 8`) runs 18.8–19.3 ms and FAILS it. Lowered only, never raised (inv 50).
 */
const tenon = (end: 'min' | 'max', round: boolean): RectTenon => ({ id: `t-${end}`, end, length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25, ...(round ? { ends: 'round' as const } : {}) });
const rails = (round: boolean): Board[] => [0, 1, 2, 3].map((i) => ({
  ...createBoard({ id: `r${i}`, name: `Rail ${i}`, length: 16, width: 3, thickness: 0.75, position: [0, i * 4, 0] }),
  rectTenons: [tenon('min', round), tenon('max', round)],
}));
let tick = 0;
function rebuild(bs: Board[]): number {
  tick += 1;
  const moved = bs.map((b0) => ({ ...b0, position: [tick * 1e-6, b0.position[1], 0] as Board['position'], rectTenons: b0.rectTenons!.map((t) => ({ ...t })) }));
  const start = performance.now();
  for (const b of moved) {
    const g = partGeometry(b);
    void g.edges;
    for (const body of g.bodies) bodyMesh(b, body, g.holes, g.bodies);
  }
  return performance.now() - start;
}
function minOf9(bs: Board[]): number {
  for (let i = 0; i < 20; i += 1) rebuild(bs);
  return Math.min(...Array.from({ length: 9 }, () => rebuild(bs)));
}
const ROUND_TENON_BOUND = 10;

describe('round-edged cut tenons perf: four tenoned rails rebuilt per drag frame', () => {
  it('the fixture: eight round tenons, all built', () => {
    for (const b of rails(true)) expect(builtRectTenons(b).filter((t) => t.ends === 'round')).toHaveLength(2);
  });
  it(`eight round tenons: at most ${ROUND_TENON_BOUND} ms (the minimum of 9)`, () => {
    const square = minOf9(rails(false));
    const min = minOf9(rails(true));
    if (process.env.ROUND_PERF_LOG) console.log(`ROUND_TENON_PERF square ${square.toFixed(3)} round ${min.toFixed(3)}`);
    expect(min).toBeLessThanOrEqual(ROUND_TENON_BOUND);
  });
});
