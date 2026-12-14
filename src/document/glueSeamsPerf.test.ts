import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { glueSeams } from './glueSeams';
import type { Board, HoleRow } from './types';

/**
 * `glueSeams` on a DRILLED, many-strip top (glue seams spec §3, fu 562): a 40 × 22 × 3/4 top with a row of 32 shelf-pin holes
 * along each long side, 24 strips (23 seam planes). COLD: a fresh geometry every run (the length varies, so the cache misses),
 * as a resize drag pays every frame; the MINIMUM of 7 runs after 2 warm-ups (load only inflates a run). WARM: the same geometry
 * moved returns the cached array itself (a move pays nothing).
 *
 * Measured 2026-12-14: cold 8–12 ms (minimum ~8), a plain 24-strip top ~1 ms; warm, the cached array. The bound (10 × the
 * measured cold) catches an order-of-magnitude regression, not noise; perf guards are lowered
 * only, never raised (inv 50).
 */
const BOUND_MS = 100;
const row = (id: string, inset: number): HoleRow => ({ id, face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length',
  alongFrom: 'min', station: 1, count: 32, pitch: 1.25, acrossFrom: 'min', inset });
const drilled = (length: number): Board => ({
  ...createBoard({ id: 't', material: 'pine', length, width: 22, thickness: 0.75, holes: [row('a', 1.5), row('b', 20.5)] }),
  glueUp: { strips: 24 },
});

describe('glueSeams cost (fu 562)', () => {
  it(`cold, a drilled 24-strip top: under ${BOUND_MS} ms`, () => {
    let n = 0;
    const run = () => { n += 1; const t0 = performance.now(); glueSeams(drilled(40 + n * 1e-3), []); return performance.now() - t0; };
    run(); run();
    const ms = Math.min(...Array.from({ length: 7 }, run));
    expect(ms).toBeLessThan(BOUND_MS);
  });

  it('warm: the same geometry moved returns the cached array', () => {
    const a = glueSeams(drilled(40), []);
    expect(glueSeams({ ...drilled(40), position: [12, 3, -7] }, [])).toBe(a);
    expect(a.length).toBeGreaterThan(0);
  });
});
