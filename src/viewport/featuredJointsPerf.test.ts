import { describe, expect, it } from 'vitest';
import { partGeometry } from '../document/document';
import type { Board } from '../document/document';
import { builtDovetails } from '../document/dovetails';
import { geometryBoard, profileView, shapedPart } from '../document/profiles';
import { builtSwept } from '../document/sweep';
import { featuredCases } from '../document/featuredJointFixtures';
import { loop } from '../document/sweepFixtures';
import { partMesh } from './grainTiling';

/**
 * Joints on featured parts perf (spec §3.4; plan Task 1, inv 50): a lipped drawer front (featuredCases' case 2: lap 1/4, lip
 * 3/8, ends and top) with a swept 3/8 ogee all round its show face in place of the thumbnail. A resize drag rebuilds it every
 * frame — bodies, edges and the ONE shaped mesh BoardMesh draws. Each run's part is a NEW object with the length moved by a
 * micro-inch and the profile a new object, so neither `geometryBoard`'s memo nor `partGeometry`'s key is hit. The MINIMUM
 * of 9 runs (load only inflates a run). The 3/8 ogee reaches past the 1/4 slab: a perf WORST case, not an admitted pairing.
 *
 * Bound: 3 × the median of the minimum-of-9 on a quiet machine (the `dovetailsPerf.test.ts` precedent). Measured 2026-11-01
 * (this file alone, `uptime` 1-min load 0.86–1.22, no browser running; `FEATURED_JOINT_PERF_LOG=1` with
 * `--disableConsoleIntercept` prints the minimum), seven runs: 9.80, 14.50, 9.39, 9.52, 11.91, 16.36, 10.55 ms — median
 * 10.55 → 3× = 31.65 → 32 ms. Lowered only, never raised (inv 50).
 */
const PERF_BOUND = 32;

const BASE: Board = { ...featuredCases()[1]!.both, profiles: [loop('p1', 0.375, 'ogee')] };

let tick = 0;
function rebuild(): number {
  tick += 1;
  const b: Board = { ...BASE, length: BASE.length + tick * 1e-6, profiles: BASE.profiles.map((p) => ({ ...p })) };
  const start = performance.now();
  const g = partGeometry(b);
  void g.edges;
  partMesh(b, g.bodies, g.holes);
  return performance.now() - start;
}

describe('featured joints perf: a lipped front with a swept ogee rebuilds, mesh included, inside a frame', () => {
  it('the fixture: its lipped dovetail BUILDS, the ogee is swept (no straight fallback), drawn as one shaped mesh', () => {
    expect(builtDovetails(BASE).map((d) => [d.role, d.lap, d.lip, d.lipEdges])).toEqual([['pins', 0.25, 0.375, 'max']]);
    expect(builtSwept(profileView(BASE)).map((p) => p.kind)).toEqual(['ogee']);
    expect(shapedPart(geometryBoard(BASE))).toBe(true);
  });
  it(`at most ${PERF_BOUND} ms (the minimum of 9)`, () => {
    for (let i = 0; i < 3; i += 1) rebuild();
    const min = Math.min(...Array.from({ length: 9 }, rebuild));
    if (process.env.FEATURED_JOINT_PERF_LOG) console.log(`FEATURED_JOINT_PERF_MIN ${min.toFixed(2)}`);
    expect(min).toBeLessThanOrEqual(PERF_BOUND);
  });
});
